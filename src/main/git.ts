import { execFile } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import type { GitRepoInfo, WorktreeResult } from '../shared/protocol'
import { getSettings } from './settings'

/** git 命令超时：仓库很大时 status 也可能慢，给足时间但不无限等待 */
const GIT_TIMEOUT = 15_000

const text = (zh: string, english: string): string =>
  getSettings().locale === 'en' ? english : zh

interface GitRun {
  ok: boolean
  stdout: string
  stderr: string
}

function runGit(cwd: string, args: string[]): Promise<GitRun> {
  return new Promise((resolvePromise) => {
    execFile(
      'git',
      args,
      {
        cwd,
        timeout: GIT_TIMEOUT,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
      },
      (error, stdout, stderr) => {
        resolvePromise({
          ok: !error,
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? '') || (error ? String(error.message) : '')
        })
      }
    )
  })
}

function isDirectory(path: string): boolean {
  try {
    return existsSync(path) && statSync(path).isDirectory()
  } catch {
    return false
  }
}

function firstLine(text: string): string {
  return text.trim().split('\n').filter(Boolean)[0] ?? ''
}

/** git 把进度信息也写到 stderr，取错误时要跳过 "Preparing worktree" 这类噪声 */
function errorLine(text: string): string {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const real = lines.find((line) => /^(fatal|error):/i.test(line))
  if (real) return real.replace(/^(fatal|error):\s*/i, '')
  const useful = lines.filter((line) => !/^(Preparing|HEAD is now|Note:|hint:)/i.test(line))
  return useful[0] ?? firstLine(text)
}

/** 读取项目目录的 git 状态；非仓库或 git 不可用时返回 repo=false */
export async function readGitInfo(path: string): Promise<GitRepoInfo> {
  const empty: GitRepoInfo = { repo: false, branch: null, branches: [] }
  if (!path || !isDirectory(path)) return { ...empty, error: text('目录不存在', 'Folder not found') }

  const inside = await runGit(path, ['rev-parse', '--is-inside-work-tree'])
  if (!inside.ok) {
    // 区分「不是仓库」和「git 不可用」：后者 stderr 里通常带 command not found / ENOENT
    const detail = `${inside.stderr}`.toLowerCase()
    if (detail.includes('not a git repository')) return empty
    if (detail.includes('enoent') || detail.includes('not found')) {
      return { ...empty, error: text('未找到 git 命令', 'git command not found') }
    }
    return empty
  }

  const rootResult = await runGit(path, ['rev-parse', '--show-toplevel'])
  const root = rootResult.ok ? rootResult.stdout.trim() : path

  const branchResult = await runGit(path, ['rev-parse', '--abbrev-ref', 'HEAD'])
  const rawBranch = branchResult.ok ? branchResult.stdout.trim() : ''
  const branch = rawBranch && rawBranch !== 'HEAD' ? rawBranch : null

  const branchesResult = await runGit(path, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'])
  const branches = branchesResult.ok
    ? branchesResult.stdout
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    : []
  if (branch && !branches.includes(branch)) branches.unshift(branch)
  const statusResult = await runGit(path, ['status', '--porcelain'])
  const changedFiles = statusResult.ok
    ? statusResult.stdout.split('\n').filter((line) => line.trim()).length
    : undefined
  const upstreamResult = await runGit(path, ['rev-list', '--left-right', '--count', '@{upstream}...HEAD'])
  let ahead: number | undefined
  let behind: number | undefined
  if (upstreamResult.ok) {
    const [behindText, aheadText] = upstreamResult.stdout.trim().split(/\s+/)
    behind = Number.isFinite(Number(behindText)) ? Number(behindText) : undefined
    ahead = Number.isFinite(Number(aheadText)) ? Number(aheadText) : undefined
  }

  return {
    repo: true,
    branch,
    branches,
    root,
    worktree: existsSync(join(root, '.git')) && !statSync(join(root, '.git')).isDirectory(),
    dirty: changedFiles !== undefined ? changedFiles > 0 : undefined,
    changedFiles,
    ahead,
    behind
  }
}

/** 由仓库目录推导工作树目录：<仓库父目录>/<仓库名>-<分支安全名> */
function defaultWorktreePath(repo: string, branch: string): string {
  const safe = branch.replace(/[^\w.@-]+/g, '-').replace(/^-+|-+$/g, '') || 'worktree'
  const base = `${basename(repo)}-${safe}`
  const parent = dirname(repo)
  let candidate = join(parent, base)
  let index = 2
  while (existsSync(candidate)) {
    candidate = join(parent, `${base}-${index}`)
    index += 1
  }
  return candidate
}

/**
 * 为项目创建 git 工作树。
 * existing=true 时基于已有分支检出（分支已被其他工作树占用会失败并返回原因），
 * existing=false 时以 -b 新建分支。
 */export async function createWorktree(input: {
  repo: string
  branch: string
  existing: boolean
  target?: string
}): Promise<WorktreeResult> {
  const branch = input.branch.trim()
  if (!isDirectory(input.repo)) return { path: null, error: text('项目目录不存在', 'Project folder not found') }
  if (!branch) return { path: null, error: text('请选择或填写分支名', 'Pick or type a branch name') }

  const info = await readGitInfo(input.repo)
  if (!info.repo) return { path: null, error: info.error ?? text('不是 git 仓库', 'Not a git repository') }
  const repo = info.root ?? input.repo

  const target = input.target?.trim() ? resolve(input.target.trim()) : defaultWorktreePath(repo, branch)
  if (existsSync(target)) {
    return {
      path: null,
      branch,
      error: text(`目录已存在：${target}`, `Folder already exists: ${target}`)
    }
  }

  const args = input.existing
    ? ['worktree', 'add', target, branch]
    : ['worktree', 'add', '-b', branch, target]
  const result = await runGit(repo, args)
  if (!result.ok) {
    return { path: null, branch, error: errorLine(result.stderr) || text('创建失败', 'Create failed') }
  }
  return { path: target, branch }
}

/** 在项目目录里切换分支（仅工作树内有效，不创建新目录） */
export async function checkoutBranch(input: {
  repo: string
  branch: string
}): Promise<{ ok: boolean; error?: string }> {
  const branch = input.branch.trim()
  if (!isDirectory(input.repo)) {
    return { ok: false, error: text('项目目录不存在', 'Project folder not found') }
  }
  if (!branch) return { ok: false, error: text('请选择或填写分支名', 'Pick or type a branch name') }

  const info = await readGitInfo(input.repo)
  if (!info.repo) {
    return { ok: false, error: info.error ?? text('不是 git 仓库', 'Not a git repository') }
  }
  if (info.branch === branch) return { ok: true }

  const exists = info.branches.includes(branch)
  const args = exists ? ['checkout', branch] : ['checkout', '-b', branch]
  const result = await runGit(input.repo, args)
  if (!result.ok) {
    return { ok: false, error: errorLine(result.stderr) || text('切换分支失败', 'Failed to switch branch') }
  }
  return { ok: true }
}
