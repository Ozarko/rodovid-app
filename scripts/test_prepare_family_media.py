"""Synthetic tests only; no personal images or source paths."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image, ImageCms

from prepare_family_media import FOLDERS, digest, manifest_write, prepare, repair_colors


class PrepareFamilyMediaTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name) / "source"
        self.archive = Path(self.temp.name) / "archive"
        self.root.mkdir()
        for folder in FOLDERS:
            (self.root / folder).mkdir()

    def tearDown(self):
        self.temp.cleanup()

    def image(self, folder, name, size=(800, 1200), orientation=1):
        path = self.root / folder / name
        image = Image.new("RGB", size, (140, 150, 160))
        exif = image.getexif()
        exif[274] = orientation
        exif[315] = "Synthetic test"
        image.save(path, exif=exif)
        return path

    def test_copy_orientation_metadata_and_repeatability(self):
        photo = self.image(next(iter(FOLDERS)), "fixture.jpg", orientation=6)
        result = prepare(self.root, self.archive)
        self.assertEqual(result["complete_images"], 1)
        self.assertEqual(result["errors"], {})
        copied = self.archive / "originals" / photo.relative_to(self.root)
        self.assertEqual(digest(photo), digest(copied))
        for kind, expected in (("preview", (480, 320)), ("full", (1200, 800))):
            path = self.archive / "webp" / kind / (digest(photo) + ".webp")
            with Image.open(path) as image:
                self.assertEqual(image.size, expected)
                self.assertNotIn("exif", image.info)
                self.assertNotIn("xmp", image.info)
        rerun = prepare(self.root, self.archive)
        self.assertEqual(rerun["originals_reused"], 1)
        self.assertEqual(rerun["derivatives_reused"], 2)
        self.assertEqual(len(list(self.archive.glob("manifest-*.json"))), 1)

    def test_non_srgb_profile_converted_and_versioned(self):
        path = self.root / next(iter(FOLDERS)) / "profile.tiff"
        lab = ImageCms.ImageCmsProfile(ImageCms.createProfile("LAB"))
        image = Image.new("LAB", (40, 30), (180, 145, 130))
        image.save(path, icc_profile=lab.tobytes())
        result = prepare(self.root, self.archive)
        self.assertEqual(result["complete_images"], 1)
        self.assertEqual(result["errors"], {})
        converted = self.archive / "webp" / "srgb-v2" / "full" / (digest(path) + ".webp")
        with Image.open(converted) as image:
            self.assertEqual(image.mode, "RGB")
            self.assertNotIn("icc_profile", image.info)
        self.assertEqual(digest(path), digest(self.archive / "originals" / path.relative_to(self.root)))

    def test_color_repair_keeps_v1_derivatives_unchanged(self):
        # Simulate a v1 run using a non-sRGB RGB-profile fixture. A Lab TIFF
        # exercises actual conversion in the preceding test; here a patched
        # profile check simulates the legacy v1 behavior on the same input.
        path = self.root / next(iter(FOLDERS)) / "legacy.tiff"
        lab = ImageCms.ImageCmsProfile(ImageCms.createProfile("LAB"))
        Image.new("LAB", (40, 30), (180, 145, 130)).save(path, icc_profile=lab.tobytes())
        with patch("prepare_family_media.source_profile", return_value=None):
            # Pillow cannot directly convert LAB to RGB in this legacy case;
            # simulate the original unmanaged pixels via a synthetic RGB image.
            with patch("prepare_family_media.oriented_image", return_value=Image.new("RGB", (40, 30))):
                result = prepare(self.root, self.archive)
        self.assertEqual(result["complete_images"], 1)
        manifest = next(self.archive.glob("manifest-*.json"))
        legacy = json.loads(manifest.read_text(encoding="utf-8"))
        legacy["version"] = 1
        manifest_write(self.archive, legacy)
        legacy_manifest = next(p for p in self.archive.glob("manifest-*.json")
                               if json.loads(p.read_text(encoding="utf-8"))["version"] == 1)
        previous = self.archive / "webp" / "full" / (digest(path) + ".webp")
        previous_digest = digest(previous)
        result = repair_colors(self.archive, legacy_manifest)
        self.assertEqual(result["corrected_images"], 1)
        self.assertEqual(result["errors"], {})
        self.assertEqual(digest(previous), previous_digest)
        self.assertTrue((self.archive / "webp" / "srgb-v2" / "full" / previous.name).exists())

    def test_duplicate_content_uses_scan_quality_and_single_derivatives(self):
        folders = list(FOLDERS)
        photo = self.image(folders[0], "fixture.jpg", size=(30, 40))
        duplicate = self.root / folders[1] / "same.jpg"
        duplicate.write_bytes(photo.read_bytes())
        result = prepare(self.root, self.archive)
        self.assertEqual(result["originals_copied"], 2)
        self.assertEqual(result["unique_images"], 1)
        self.assertEqual(result["derivatives_created"], 2)
        manifest = json.loads(next(self.archive.glob("manifest-*.json")).read_text(encoding="utf-8"))
        for entry in manifest["entries"]:
            self.assertEqual(entry["variants"]["full"]["quality"], 92)
            self.assertEqual(entry["variants"]["full"]["width"], 30)

    def test_existing_original_different_content_is_not_overwritten(self):
        photo = self.image(next(iter(FOLDERS)), "fixture.jpg")
        target = self.archive / "originals" / photo.relative_to(self.root)
        target.parent.mkdir(parents=True)
        target.write_bytes(b"existing bytes")
        result = prepare(self.root, self.archive)
        self.assertEqual(result["errors"], {"ValueError": 1})
        self.assertEqual(target.read_bytes(), b"existing bytes")
        self.assertEqual(result["complete_images"], 0)

    def test_rejects_overlapping_archive(self):
        with self.assertRaises(ValueError):
            prepare(self.root, self.root / "archive")

    def test_bad_image_still_copied_but_not_converted(self):
        path = self.root / next(iter(FOLDERS)) / "broken.jpg"
        path.write_bytes(b"not an image")
        result = prepare(self.root, self.archive)
        self.assertEqual(result["originals_copied"], 1)
        self.assertEqual(result["complete_images"], 0)
        self.assertEqual(result["errors"], {"UnidentifiedImageError": 1})
        self.assertEqual((self.archive / "originals" / path.relative_to(self.root)).read_bytes(), path.read_bytes())


if __name__ == "__main__":
    unittest.main()
