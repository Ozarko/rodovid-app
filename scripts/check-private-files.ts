import { execFileSync } from 'node:child_process'
import process from 'node:process'

const privatePath = /(?:^|\/)(?:data|private|backups|media|family-archive)(?:\/|$)|\.(?:ged|gedcom|ged\.zip|sqlite3?|db|db-wal|db-shm|jpe?g|png|pdf)$/i
const envPath = /(?:^|\/)\.env(?:\.|$)/i
const approvedTemplate = /(?:^|\/)\.env\.example$/i
const secretPattern = 'sb_secret_[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----'

function containsPrivatePath(path: string): boolean {
  return privatePath.test(path) || (envPath.test(path) && !approvedTemplate.test(path))
}

function stagedSecretFiles(): string[] {
  const command = ['grep', '--cached', '-Il', '-E', '-e', secretPattern, '--', '.']
  try {
    const output = execFileSync('git', command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    return output.trim().split(/\r?\n/).filter(Boolean)
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === 1) {
      return []
    }
    throw error
  }
}

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)
const blocked = [...new Set([...tracked.filter(containsPrivatePath), ...stagedSecretFiles()])]
if (blocked.length > 0) {
  process.stderr.write('Private or secret-bearing tracked paths detected:\n' + blocked.join('\n') + '\n')
  process.exitCode = 1
} else {
  process.stdout.write('Repository privacy check passed.\n')
}
