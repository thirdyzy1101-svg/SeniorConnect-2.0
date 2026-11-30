import React, { useEffect, useState } from 'react';
import { Download, FileCode2, FolderGit2, CheckCircle2, Info } from 'lucide-react';
import {
  downloadGitHubZip,
  downloadStandaloneHtml,
  fetchBundleManifest,
} from '../utils/githubExport';

interface ExportGithubPanelProps {
  onNotify: (message: string) => void;
}

export const ExportGithubPanel: React.FC<ExportGithubPanelProps> = ({ onNotify }) => {
  const [fileList, setFileList] = useState<string[]>([]);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingHtml, setDownloadingHtml] = useState(false);

  useEffect(() => {
    fetchBundleManifest()
      .then((entries) => setFileList(entries.map((e) => e.path)))
      .catch(() => setFileList([]));
  }, []);

  const handleDownloadZip = async () => {
    try {
      setDownloadingZip(true);
      const count = await downloadGitHubZip();
      onNotify(`Downloaded SeniorConnect-2.0-github.zip (${count} files).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create ZIP archive.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadHtml = async () => {
    try {
      setDownloadingHtml(true);
      await downloadStandaloneHtml();
      onNotify('Downloaded SeniorConnect-2.0.html with embedded ASL & FSL models.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to generate HTML file.');
    } finally {
      setDownloadingHtml(false);
    }
  };

  return (
    <section
      id="export"
      className="rounded-2xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-white dark:bg-[#15211D] p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6EFEA] dark:border-[#243731] pb-4">
        <div>
          <p className="text-sm font-semibold text-[#125B4F] dark:text-emerald-400">
            GitHub-ready source &amp; standalone export
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#142621] dark:text-slate-100">
            Download Files for GitHub
          </h2>
        </div>
        <span className="font-mono text-xs text-[#556B64] dark:text-slate-400 tabular-nums">
          {fileList.length > 0 ? `${fileList.length} repository files` : 'Ready'}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <p className="text-base leading-relaxed text-[#2F443E] dark:text-slate-300">
            Choose either the full GitHub repository ZIP (includes a <code className="font-mono text-sm">.github/workflows/deploy.yml</code> auto-builder for GitHub Pages) or the single standalone HTML file that runs directly without a build step.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloadingZip}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] disabled:opacity-60 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-5 py-3 text-base font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <FolderGit2 className="h-5 w-5" aria-hidden="true" />
              <span>
                {downloadingZip ? 'Packaging ZIP…' : 'Download GitHub Repository (.zip)'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadHtml}
              disabled={downloadingHtml}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#EDF4F0] hover:bg-[#E1EDE6] disabled:opacity-60 dark:bg-[#1E2E29] dark:hover:bg-[#263B34] px-5 py-3 text-base font-semibold text-[#125B4F] dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
            >
              <FileCode2 className="h-5 w-5" aria-hidden="true" />
              <span>
                {downloadingHtml ? 'Building HTML…' : 'Download Standalone HTML'}
              </span>
            </button>
          </div>

          <div className="rounded-xl bg-[#F7FAF8] dark:bg-[#0D1513] border border-[#D7E4DD] dark:border-[#2A3F38] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#142621] dark:text-slate-100">
              <Info className="h-4 w-4 text-[#125B4F] dark:text-emerald-400 shrink-0" />
              <span>How to open it live on GitHub</span>
            </div>
            <ol className="list-decimal pl-5 space-y-1.5 text-sm text-[#455A54] dark:text-slate-300">
              <li>
                <strong>Full React App (.zip):</strong> Unzip the folder, upload all files (including <code className="font-mono text-xs">.github</code>) to your GitHub repo, then go to <strong>Settings → Pages → Source: GitHub Actions</strong>. GitHub builds and opens your live HTTPS link automatically.
              </li>
              <li>
                <strong>Zero-Build Single File (Standalone HTML):</strong> Download <code className="font-mono text-xs">SeniorConnect-2.0.html</code>, rename it to <code className="font-mono text-xs">index.html</code>, upload it to GitHub, and set <strong>Settings → Pages → Deploy from branch (main)</strong>—or double-click it locally.
              </li>
            </ol>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-[#F7FAF8] dark:bg-[#0D1513] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#142621] dark:text-slate-100">
            <Download className="h-4 w-4 text-[#125B4F] dark:text-emerald-400" aria-hidden="true" />
            <span>Included in ZIP package</span>
          </div>
          <ul className="mt-3 max-h-[240px] overflow-y-auto space-y-1.5 pr-1 font-mono text-xs text-[#455A54] dark:text-slate-300">
            {fileList.length > 0 ? (
              fileList.map((file) => (
                <li key={file} className="flex items-center gap-2 truncate">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{file}</span>
                </li>
              ))
            ) : (
              <li>Loading repository manifest…</li>
            )}
          </ul>
        </div>
      </div>
    </section>
  );
};
