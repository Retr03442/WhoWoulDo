import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Vite/Rolldown treat "?" and "#" in the project root as URL query/hash
// separators and fail to resolve the entry. When that happens, mirror the
// project to a sibling temp directory (same filesystem, so node_modules can be
// hardlinked instantly), build there and copy `dist` back.
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const viteBin = path.join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js')

function runVite(cwd) {
  return spawnSync(process.execPath, [viteBin, 'build'], { cwd, stdio: 'inherit' })
}

function needsSafeRoot(root) {
  return root.includes('?') || root.includes('#')
}

if (!needsSafeRoot(projectRoot)) {
  const result = runVite(projectRoot)
  process.exit(result.status ?? 1)
}

let safeBase = path.dirname(projectRoot)
while (needsSafeRoot(safeBase)) {
  const parent = path.dirname(safeBase)
  if (parent === safeBase) break
  safeBase = parent
}

const tempRoot = fs.mkdtempSync(path.join(safeBase, '.spicy-ask-build-'))
let exitCode = 1

try {
  const skip = new Set(['node_modules', 'dist', '.git'])
  fs.cpSync(projectRoot, tempRoot, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(projectRoot, src)
      if (!rel) return true
      return !skip.has(rel.split(path.sep)[0])
    },
  })

  try {
    execFileSync('cp', ['-al', path.join(projectRoot, 'node_modules'), path.join(tempRoot, 'node_modules')])
  } catch {
    fs.cpSync(path.join(projectRoot, 'node_modules'), path.join(tempRoot, 'node_modules'), {
      recursive: true,
    })
  }

  const result = runVite(tempRoot)
  if (result.status !== 0) {
    exitCode = result.status ?? 1
  } else {
    fs.rmSync(path.join(projectRoot, 'dist'), { recursive: true, force: true })
    fs.cpSync(path.join(tempRoot, 'dist'), path.join(projectRoot, 'dist'), { recursive: true })
    exitCode = 0
  }
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true })
}

process.exit(exitCode)
