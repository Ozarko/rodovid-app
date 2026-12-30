"""Build a private, append-only local family media archive. No network operations."""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import tempfile

from PIL import Image, ImageCms, ImageOps

FOLDERS = {
    "Сімейні фото": 85,
    "Сімейні документи": 92,
    "Львівські скани": 92,
    "Скани Skanoteka": 92,
    "foto-myheritage": 85,
}
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".bmp", ".webp"}
VARIANTS = {"preview": 480, "full": 2400}


def digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def linked(path: Path) -> bool:
    return path.is_symlink() or path.is_junction()


def ensure_directory(path: Path) -> None:
    # Check all ancestors so an existing junction cannot redirect archive writes.
    for ancestor in [*reversed(path.parents), path]:
        if linked(ancestor):
            raise ValueError("linked archive path")
        ancestor.mkdir(exist_ok=True)
        if not ancestor.is_dir():
            raise ValueError("not an archive directory")


def checked_files(root: Path):
    for folder, quality in FOLDERS.items():
        directory = root / folder
        if linked(directory) or not directory.is_dir():
            raise ValueError("source folder missing or linked")
        for current, directories, files in directory.walk(follow_symlinks=False):
            directories[:] = sorted(name for name in directories if not linked(current / name))
            for name in sorted(files):
                path = current / name
                if path.suffix.lower() not in IMAGE_SUFFIXES:
                    continue
                if linked(path) or not path.is_file():
                    continue
                yield path, quality


def publish_no_replace(temp: Path, target: Path) -> None:
    # A hard link is an atomic, no-overwrite publish on NTFS.
    os.link(temp, target)


def copy_original(source: Path, target: Path, expected: str) -> bool:
    ensure_directory(target.parent)
    if linked(target):
        raise ValueError("linked original target")
    if target.exists():
        if digest(target) != expected:
            raise ValueError("original target hash mismatch")
        return False
    fd, name = tempfile.mkstemp(prefix=".copy-", dir=target.parent)
    temp = Path(name)
    try:
        with os.fdopen(fd, "wb") as dest, source.open("rb") as origin:
            shutil.copyfileobj(origin, dest)
            dest.flush()
            os.fsync(dest.fileno())
        if digest(temp) != expected:
            raise ValueError("source changed during copy")
        publish_no_replace(temp, target)
        if digest(target) != expected:
            raise ValueError("copied original hash mismatch")
        return True
    finally:
        temp.unlink(missing_ok=True)


def source_profile(image: Image.Image):
    data = image.info.get("icc_profile")
    if not data:
        return None
    profile = ImageCms.ImageCmsProfile(io.BytesIO(data))
    description = ImageCms.getProfileDescription(profile).strip().casefold()
    if description in {"srgb", "srgb iec61966-2.1"}:
        return None
    return profile


def needs_color_conversion(source: Path) -> bool:
    with Image.open(source) as image:
        return source_profile(image) is not None


def oriented_image(source: Path) -> Image.Image:
    with Image.open(source) as image:
        if getattr(image, "n_frames", 1) != 1:
            raise ValueError("multi-frame image requires review")
        # Preserve visible orientation; never crop, upscale or modify the original.
        oriented = ImageOps.exif_transpose(image)
        mode = "RGBA" if "A" in oriented.getbands() or "transparency" in oriented.info else "RGB"
        profile = source_profile(oriented)
        if profile is None:
            converted = oriented.convert(mode)
        else:
            alpha = oriented.convert("RGBA").getchannel("A") if mode == "RGBA" else None
            color = oriented.convert("RGB") if oriented.mode == "RGBA" else oriented
            converted = ImageCms.profileToProfile(color, profile, ImageCms.createProfile("sRGB"), outputMode="RGB")
            if alpha is not None:
                converted.putalpha(alpha)
        converted.info.clear()
        return converted


def inspect_webp(path: Path, expected_size: tuple[int, int]) -> dict:
    if linked(path):
        raise ValueError("linked derivative target")
    with Image.open(path) as image:
        image.load()
        if image.format != "WEBP" or image.size != expected_size:
            raise ValueError("invalid derivative dimensions or format")
        # No EXIF, GPS, XMP or ICC metadata is retained.
        if any(key in image.info for key in ("exif", "xmp", "icc_profile")):
            raise ValueError("derivative metadata present")
        if getattr(image, "n_frames", 1) != 1:
            raise ValueError("unexpected derivative animation")
        return {
            "sha256": digest(path), "bytes": path.stat().st_size,
            "width": image.width, "height": image.height,
        }


def derive(source: Path, target: Path, size: int, quality: int) -> tuple[dict, bool]:
    ensure_directory(target.parent)
    with oriented_image(source) as image:
        image.thumbnail((size, size), Image.Resampling.LANCZOS)
        fd, name = tempfile.mkstemp(prefix=".webp-", dir=target.parent)
        temp = Path(name)
        os.close(fd)
        try:
            image.save(temp, format="WEBP", quality=quality, method=6)
            expected = inspect_webp(temp, image.size)
            if linked(target):
                raise ValueError("linked derivative target")
            if target.exists():
                actual = inspect_webp(target, image.size)
                if actual != expected:
                    raise ValueError("existing derivative differs from deterministic output")
                return actual, False
            publish_no_replace(temp, target)
            return inspect_webp(target, image.size), True
        finally:
            temp.unlink(missing_ok=True)


def inventory(root: Path) -> tuple[list[dict], Counter, dict[str, int]]:
    entries: list[dict] = []
    errors: Counter = Counter()
    qualities: dict[str, int] = {}
    for source, quality in checked_files(root):
        relative = source.relative_to(root)
        try:
            sha = digest(source)
            entries.append({"relative_path": relative.as_posix(), "sha256": sha, "bytes": source.stat().st_size})
            qualities[sha] = max(quality, qualities.get(sha, quality))
        except (OSError, ValueError) as error:
            errors[type(error).__name__] += 1
            entries.append({"relative_path": relative.as_posix(), "error": type(error).__name__})
    return entries, errors, qualities


def manifest_write(archive: Path, data: dict) -> None:
    serialized = (json.dumps(data, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode("utf-8")
    name = "manifest-" + hashlib.sha256(serialized).hexdigest() + ".json"
    target = archive / name
    if linked(target):
        raise ValueError("linked manifest target")
    if target.exists():
        if target.read_bytes() != serialized:
            raise ValueError("manifest target mismatch")
        return
    fd, name = tempfile.mkstemp(prefix=".manifest-", dir=archive)
    temp = Path(name)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(serialized)
            stream.flush()
            os.fsync(stream.fileno())
        publish_no_replace(temp, target)
    finally:
        temp.unlink(missing_ok=True)


def prepare(root: Path, archive: Path) -> dict:
    root = root.absolute()
    archive = archive.absolute()
    if root.resolve() == archive.resolve() or root.resolve() in archive.resolve().parents:
        raise ValueError("archive overlaps source")
    if archive.resolve() in root.resolve().parents:
        raise ValueError("source overlaps archive")
    ensure_directory(archive)
    entries, errors, qualities = inventory(root)
    sums: Counter = Counter()
    derivatives: dict[str, dict] = {}
    for entry in entries:
        if "error" in entry:
            continue
        relative = Path(entry["relative_path"])
        sha = entry["sha256"]
        source = root / relative
        target = archive / "originals" / relative
        try:
            created = copy_original(source, target, sha)
            sums["originals_copied" if created else "originals_reused"] += 1
            sums["original_bytes"] += entry["bytes"]
            if sha not in derivatives:
                variants = {}
                color_managed = needs_color_conversion(target)
                derivative_root = archive / "webp" / "srgb-v2" if color_managed else archive / "webp"
                for variant, bound in VARIANTS.items():
                    path = derivative_root / variant / (sha + ".webp")
                    metadata, created = derive(target, path, bound, qualities[sha])
                    sums["derivatives_created" if created else "derivatives_reused"] += 1
                    sums["derivative_bytes"] += metadata["bytes"]
                    variants[variant] = {
                        **metadata, "relative_path": path.relative_to(archive).as_posix(),
                        "quality": qualities[sha],
                    }
                derivatives[sha] = variants
            entry["original_path"] = target.relative_to(archive).as_posix()
            entry["variants"] = derivatives[sha]
        except (OSError, ValueError, Image.DecompressionBombError, ImageCms.PyCMSError) as error:
            errors[type(error).__name__] += 1
            entry["error"] = type(error).__name__
    data = {"version": 2, "entries": entries}
    manifest_write(archive, data)
    return {
        "images": len(entries), "unique_images": len(qualities),
        "complete_images": sum("variants" in entry for entry in entries),
        **sums, "errors": dict(errors),
    }


def safe_existing_original(archive: Path, relative: str, expected: str) -> Path:
    target = archive / relative
    if not target.resolve().is_relative_to((archive / "originals").resolve()):
        raise ValueError("original outside archive")
    if linked(target) or any(linked(parent) for parent in target.parents):
        raise ValueError("linked archive original")
    if digest(target) != expected:
        raise ValueError("original hash mismatch")
    return target


def repair_colors(archive: Path, manifest: Path) -> dict:
    """Upgrade a v1 manifest without regenerating or changing its existing derivatives."""
    if manifest.parent.resolve() != archive.resolve() or linked(manifest):
        raise ValueError("manifest outside archive")
    if manifest.name != "manifest-" + digest(manifest) + ".json":
        raise ValueError("manifest hash mismatch")
    data = json.loads(manifest.read_text(encoding="utf-8"))
    if data["version"] != 1:
        raise ValueError("expected a version 1 manifest")
    corrected = {}
    counts = Counter()
    errors = Counter()
    for entry in data["entries"]:
        if "variants" not in entry:
            continue
        sha = entry["sha256"]
        try:
            target = safe_existing_original(archive, entry["original_path"], sha)
            if not needs_color_conversion(target):
                continue
            if sha not in corrected:
                variants = {}
                for variant, bound in VARIANTS.items():
                    path = archive / "webp" / "srgb-v2" / variant / (sha + ".webp")
                    quality = entry["variants"][variant]["quality"]
                    metadata, created = derive(target, path, bound, quality)
                    counts["derivatives_created" if created else "derivatives_reused"] += 1
                    counts["derivative_bytes"] += metadata["bytes"]
                    variants[variant] = {
                        **metadata, "relative_path": path.relative_to(archive).as_posix(),
                        "quality": quality,
                    }
                corrected[sha] = variants
            entry["variants"] = corrected[sha]
            counts["corrected_images"] += 1
        except (OSError, ValueError, ImageCms.PyCMSError) as error:
            errors[type(error).__name__] += 1
            entry["color_error"] = type(error).__name__
    data["version"] = 2
    manifest_write(archive, data)
    return {**counts, "errors": dict(errors)}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--repair-colors", type=Path, metavar="V1_MANIFEST")
    args = parser.parse_args()
    try:
        result = repair_colors(args.archive.absolute(), args.repair_colors.absolute()) if args.repair_colors else prepare(args.source, args.archive)
    except (OSError, ValueError) as error:
        print(json.dumps({"errors": {type(error).__name__: 1}}))
        return 1
    print(json.dumps(result))
    return 1 if result["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
