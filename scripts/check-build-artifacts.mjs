import { execFileSync } from 'node:child_process'

// Include untracked output: a new source module also needs its emitted files.
const changes = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'lib'], {
  encoding: 'utf8',
})
if (changes.trim()) {
  console.error('Build artifacts differ from the committed lib/. Run the build and commit its output:\n' + changes)
  process.exitCode = 1
}
