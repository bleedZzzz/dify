import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'

const SCRIPT = fileURLToPath(new URL('./release-write-checksums.sh', import.meta.url))
const SCRIPTS_DIR = fileURLToPath(new URL('.', import.meta.url))
const INSTALLERS = ['install-cli.sh', 'install.ps1', 'install-r2.sh', 'install-r2.ps1']

function sha256(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex')
}

function run(distDir: string, version: string, env: Record<string, string> = {}) {
  return spawnSync('bash', [SCRIPT], {
    encoding: 'utf8',
    env: {
      ...process.env,
      CLI_VERSION: version,
      DIST_DIR: distDir,
      DIFYCTL_STAGE_INSTALLERS: '',
      ...env,
    },
  })
}

describe('release-write-checksums.sh', () => {
  it('writes the binary manifest plus versioned installer scripts and sidecar checksums', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'difyctl-checksums-'))
    try {
      const distDir = join(tmp, 'bin')
      mkdirSync(distDir)
      const version = '9.9.9'
      const binary = `difyctl-v${version}-linux-x64`
      writeFileSync(join(distDir, binary), 'binary')

      const r = run(distDir, version, { DIFYCTL_STAGE_INSTALLERS: '1' })
      expect(r.status, r.stderr).toBe(0)

      const manifest = readFileSync(join(distDir, `difyctl-v${version}-checksums.txt`), 'utf8')
      expect(manifest).toContain(`${sha256(Buffer.from('binary'))}  ${binary}\n`)
      expect(manifest).not.toContain('.sha256')

      for (const installer of INSTALLERS) {
        const staged = `difyctl-v${version}-${installer}`
        const bytes = readFileSync(join(distDir, staged))
        expect(bytes).toEqual(readFileSync(join(SCRIPTS_DIR, installer)))

        const digest = sha256(bytes)
        expect(manifest).toContain(`${digest}  ${staged}\n`)

        const sidecar = readFileSync(join(distDir, `${staged}.sha256`), 'utf8')
        expect(sidecar.trim().split(/\s+/)).toEqual([digest, staged])
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('hashes binaries only unless installer staging is requested', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'difyctl-checksums-'))
    try {
      const distDir = join(tmp, 'bin')
      mkdirSync(distDir)
      const version = '9.9.9'
      const binary = `difyctl-v${version}-linux-x64`
      writeFileSync(join(distDir, binary), 'binary')

      const r = run(distDir, version)
      expect(r.status, r.stderr).toBe(0)

      const manifest = readFileSync(join(distDir, `difyctl-v${version}-checksums.txt`), 'utf8')
      expect(manifest).toBe(`${sha256(Buffer.from('binary'))}  ${binary}\n`)
      expect(existsSync(join(distDir, `difyctl-v${version}-install-cli.sh`))).toBe(false)
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('refuses to publish installer scripts when no binaries match the version', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'difyctl-checksums-'))
    try {
      const distDir = join(tmp, 'bin')
      mkdirSync(distDir)
      const version = '9.9.9'

      const r = run(distDir, version, { DIFYCTL_STAGE_INSTALLERS: '1' })
      expect(r.status).not.toBe(0)
      expect(r.stderr).toContain('no binaries matching')
      expect(existsSync(join(distDir, `difyctl-v${version}-install-cli.sh`))).toBe(false)
      expect(existsSync(join(distDir, `difyctl-v${version}-install-cli.sh.sha256`))).toBe(false)
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  })
})
