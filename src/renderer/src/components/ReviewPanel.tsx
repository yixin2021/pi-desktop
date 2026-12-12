import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import type { ReviewFile, ReviewFileDiff, ReviewState } from '../../../shared/protocol'
import { useAppStore } from '../store/app-store'
import { DiffView } from './DiffView'
import { Icon } from './Icon'

interface ReviewPanelProps {
  visible: boolean
}

const EMPTY_REVIEW: ReviewState = {
  repo: false,
  root: null,
  branch: null,
  files: [],
  changedFiles: 0
}

function statusLabel(file: ReviewFile): string {
  if (file.indexStatus === '?' || file.worktreeStatus === '?') return 'U'
  const status = file.indexStatus !== ' ' ? file.indexStatus : file.worktreeStatus
  return status.trim() || 'M'
}

function statusClass(file: ReviewFile): string {
  const status = statusLabel(file)
  if (status === 'A' || status === 'U') return 'is-added'
  if (status === 'D') return 'is-deleted'
  if (status === 'R' || status === 'C') return 'is-renamed'
  return 'is-modified'
}

function relativePath(path: string): string {
  const parts = path.split('/')
  return parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : path
}

export function ReviewPanel({ visible }: ReviewPanelProps): ReactElement {
  const workspace = useAppStore((state) => state.active)
  const openFilePanel = useAppStore((state) => state.openFilePanel)
  const [review, setReview] = useState<ReviewState>(EMPTY_REVIEW)
  const [selected, setSelected] = useState<string | null>(null)
  const [diff, setDiff] = useState<ReviewFileDiff | null>(null)
  const [loading, setLoading] = useState(false)
  const [diffLoading, setDiffLoading] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const files = review.files
  const selectedFile = useMemo(
    () => files.find((file) => file.path === selected) ?? null,
    [files, selected]
  )

  const refresh = useCallback(async (): Promise<void> => {
    if (!workspace) return
    setLoading(true)
    setError(null)
    try {
      const next = await window.pi.gitReview(workspace)
      setReview(next)
      if (next.error) setError(next.error)
      setSelected((current) =>
        current && next.files.some((file) => file.path === current)
          ? current
          : next.files[0]?.path ?? null
      )
    } catch (cause) {
      setError(String(cause))
      setReview(EMPTY_REVIEW)
    } finally {
      setLoading(false)
    }
  }, [workspace])

  useEffect(() => {
    if (!visible) return
    void refresh()
  }, [refresh, visible])

  useEffect(() => {
    if (!visible || !workspace || !selectedFile) {
      setDiff(null)
      return
    }
    let cancelled = false
    setDiffLoading(true)
    void window.pi
      .gitReviewFile({
        repo: workspace,
        path: selectedFile.path,
        staged: selectedFile.staged,
        unstaged: selectedFile.unstaged
      })
      .then((next) => {
        if (!cancelled) setDiff(next)
      })
      .catch((cause) => {
        if (!cancelled) setDiff({ path: selectedFile.path, patch: '', stagedPatch: '', additions: 0, deletions: 0, binary: false, error: String(cause) })
      })
      .finally(() => {
        if (!cancelled) setDiffLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedFile, visible, workspace])

  const stage = async (file: ReviewFile, staged: boolean): Promise<void> => {
    if (!workspace) return
    setBusy(file.path)
    setError(null)
    try {
      const result = await window.pi.gitStage({ repo: workspace, path: file.path, staged })
      if (!result.ok) setError(result.error ?? '操作失败')
      await refresh()
    } catch (cause) {
      setError(String(cause))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="review-panel" aria-label="工作区变更">
      <header className="review-panel-head">
        <div className="review-panel-meta">
          <Icon name="git-branch" size={13} />
          <span className="review-panel-branch">{review.branch ?? '未检测到分支'}</span>
          <span className="review-panel-count">{`${review.changedFiles} 个变更`}</span>
        </div>
        <button
          className="icon-button"
          type="button"
          title="刷新变更"
          disabled={loading}
          onClick={() => void refresh()}
        >
          <Icon name="refresh" size={14} />
        </button>
      </header>

      {error ? <div className="review-panel-error">{error}</div> : null}

      {loading && files.length === 0 ? (
        <div className="file-panel-empty">
          <span className="spinner" />
          读取变更中…
        </div>
      ) : !review.repo ? (
        <div className="file-panel-empty">当前目录不是 git 仓库</div>
      ) : files.length === 0 ? (
        <div className="file-panel-empty">工作区没有未提交的变更</div>
      ) : (
        <div className="review-panel-body">
          <div className="review-file-list">
            {files.map((file) => (
              <div
                key={file.path}
                className={`review-file ${selected === file.path ? 'is-active' : ''}`}
              >
                <button
                  className="review-file-main"
                  type="button"
                  title={file.relativePath}
                  onClick={() => setSelected(file.path)}
                >
                  <span className={`review-file-status ${statusClass(file)}`}>{statusLabel(file)}</span>
                  <span className="review-file-name">{relativePath(file.relativePath)}</span>
                  <span className="review-file-stats">
                    {file.additions > 0 ? <span className="diff-add">+{file.additions}</span> : null}
                    {file.deletions > 0 ? <span className="diff-del">−{file.deletions}</span> : null}
                  </span>
                </button>
                <span className="review-file-actions">
                  {file.staged ? (
                    <button
                      className="review-file-action"
                      type="button"
                      title="取消暂存"
                      disabled={busy === file.path}
                      onClick={() => void stage(file, true)}
                    >
                      <Icon name="minus" size={11} />
                    </button>
                  ) : null}
                  {file.unstaged ? (
                    <button
                      className="review-file-action"
                      type="button"
                      title="暂存文件"
                      disabled={busy === file.path}
                      onClick={() => void stage(file, false)}
                    >
                      <Icon name="plus" size={11} />
                    </button>
                  ) : null}
                </span>
              </div>
            ))}
          </div>

          <div className="review-diff">
            {selectedFile ? (
              <div className="review-diff-head">
                <button
                  className="review-diff-path"
                  type="button"
                  title={selectedFile.path}
                  onClick={() => openFilePanel(selectedFile.path)}
                >
                  {selectedFile.relativePath}
                </button>
                <span className="review-diff-tags">
                  {selectedFile.staged ? <span className="review-tag">已暂存</span> : null}
                  {selectedFile.unstaged ? <span className="review-tag">未暂存</span> : null}
                </span>
              </div>
            ) : null}
            {diffLoading ? (
              <div className="file-panel-empty">
                <span className="spinner" />
                读取 diff 中…
              </div>
            ) : diff?.error ? (
              <div className="file-panel-empty is-error">{diff.error}</div>
            ) : diff?.binary ? (
              <div className="file-panel-empty">二进制文件，不显示文本 diff</div>
            ) : (
              <>
                {diff?.stagedPatch ? (
                  <DiffView
                    diff={{
                      path: selectedFile?.path ?? null,
                      patch: diff.stagedPatch,
                      additions: diff.additions,
                      deletions: diff.deletions,
                      status: 'modified'
                    }}
                    cwd={review.root}
                  />
                ) : null}
                {diff?.patch ? (
                  <DiffView
                    diff={{
                      path: selectedFile?.path ?? null,
                      patch: diff.patch,
                      additions: diff.additions,
                      deletions: diff.deletions,
                      status: 'modified'
                    }}
                    cwd={review.root}
                  />
                ) : null}
                {!diff?.stagedPatch && !diff?.patch ? (
                  <div className="file-panel-empty">没有可显示的文本变更</div>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
