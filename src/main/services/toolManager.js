'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const { ALLOWED_GITHUB_API_REPOS } = require('../../shared/constants');
const { compareReleaseTags } = require('../../shared/versionUtils');
const { validateHash, validateFilePath, sanitizeFilename } = require('../../shared/validators');
const { assertSafeDownloadUrl, assertInsideDirectory, redactUserPath } = require('./securityGuard');

function httpsGetJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'iOS-Jailbreak-Assistant/1.0.0',
          Accept: 'application/vnd.github+json',
        },
        timeout: timeoutMs,
      },
      (res) => {
        if (res.statusCode !== 200) {
          let errBody = '';
          res.on('data', (c) => { errBody += c.toString('utf8').slice(0, 500); });
          res.on('end', () => reject(new Error(`GitHub API HTTP ${res.statusCode}${errBody ? `: ${errBody.slice(0, 120)}` : ''}`)));
          return;
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch (err) {
            reject(new Error(`Invalid JSON from GitHub API: ${err.message}`));
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('GitHub API request timed out.'));
    });
    req.on('error', reject);
  });
}

function computeFileHash(filePath, algorithm = 'sha256') {
  return new Promise((resolve, reject) => {
    const allowedAlgo = algorithm === 'sha1' ? 'sha1' : 'sha256';
    const hash = crypto.createHash(allowedAlgo);
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
  });
}

function createToolManager({ repos, logger, defaultDownloadDir }) {
  async function checkOneToolUpdate(toolId) {
    const tool = repos.tools.getById(toolId);
    if (!tool) return { ok: false, error: `Unknown tool: ${toolId}` };
    if (!tool.github_repo) {
      return { ok: true, status: 'no_repo', message: `${tool.name} does not expose a GitHub releases feed.` };
    }
    if (!ALLOWED_GITHUB_API_REPOS.includes(tool.github_repo)) {
      return { ok: false, error: `Repository "${tool.github_repo}" is not in the verified upstream allowlist.` };
    }

    const checkedAt = new Date().toISOString();
    const apiUrl = `https://api.github.com/repos/${tool.github_repo}/releases/latest`;
    try {
      const release = await httpsGetJson(apiUrl, 9000);
      const tag = String(release.tag_name || '').trim();
      if (!tag) {
        repos.tools.updateRemoteInfo(tool.id, { checkedAt, status: 'no_releases' });
        return { ok: true, toolId: tool.id, status: 'no_releases', message: 'No published latest release found on GitHub.' };
      }
      const cmp = compareReleaseTags(tool.latest_version, tag);
      const status = cmp < 0 ? 'update_available' : 'up_to_date';
      repos.tools.updateRemoteInfo(tool.id, {
        checkedAt,
        remoteVersion: tag.replace(/^v/i, ''),
        releaseUrl: release.html_url || tool.release_url,
        publishedAt: release.published_at || null,
        status,
      });
      if (logger) {
        logger.info('tool-manager', `Checked upstream release for ${tool.name}: local=${tool.latest_version}, remote=${tag} (${status})`);
      }
      return {
        ok: true,
        toolId: tool.id,
        status,
        localVersion: tool.latest_version,
        remoteVersion: tag.replace(/^v/i, ''),
        releaseUrl: release.html_url || tool.release_url,
        publishedAt: release.published_at || null,
        checkedAt,
      };
    } catch (err) {
      repos.tools.updateRemoteInfo(tool.id, { checkedAt, status: 'check_failed' });
      if (logger) {
        logger.warn('tool-manager', `Upstream update check failed for ${tool.name}: ${err.message}`);
      }
      return { ok: false, toolId: tool.id, error: err.message, checkedAt };
    }
  }

  async function checkAllUpdates() {
    const tools = repos.tools.list().filter((t) => t.github_repo && ALLOWED_GITHUB_API_REPOS.includes(t.github_repo));
    const results = [];
    for (const tool of tools) {
      // Sequential to respect GitHub unauthenticated rate limits gracefully
      results.push(await checkOneToolUpdate(tool.id));
    }
    return {
      ok: true,
      checkedCount: results.length,
      succeededCount: results.filter((r) => r.ok).length,
      failedCount: results.filter((r) => !r.ok).length,
      results,
      tools: repos.tools.list(),
    };
  }

  async function verifyLocalFile({ filePath, toolId = '', expectedHash = '', algorithm = 'sha256' }) {
    const pathVal = validateFilePath(filePath);
    if (!pathVal.valid) return { ok: false, error: pathVal.error };
    const resolvedPath = path.resolve(pathVal.value);

    if (!fs.existsSync(resolvedPath)) {
      return { ok: false, error: 'Selected file does not exist or is not accessible.' };
    }
    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) {
      return { ok: false, error: 'Selected path is not a regular file.' };
    }

    const tool = toolId ? repos.tools.getById(toolId) : null;
    let algo = algorithm === 'sha1' ? 'sha1' : 'sha256';
    let targetExpected = '';
    let hashSource = 'Manual user input';

    if (expectedHash && expectedHash.trim()) {
      const hv = validateHash(expectedHash, algo);
      if (!hv.valid) return { ok: false, error: hv.error };
      targetExpected = hv.value;
    } else if (tool) {
      if (tool.primary_asset_sha256) {
        algo = 'sha256';
        targetExpected = tool.primary_asset_sha256.toLowerCase();
        hashSource = tool.hash_source || 'Official upstream release digest';
      } else if (tool.primary_asset_sha1) {
        algo = 'sha1';
        targetExpected = tool.primary_asset_sha1.toLowerCase();
        hashSource = tool.hash_source || 'Official upstream release digest';
      } else {
        hashSource = 'No official upstream digest published — hash computed for manual inspection';
      }
    } else {
      hashSource = 'Computed digest (no expected hash provided)';
    }

    try {
      const computedHash = await computeFileHash(resolvedPath, algo);
      let matchStatus = 'no_reference';
      if (targetExpected) {
        matchStatus = computedHash === targetExpected ? 'verified_match' : 'mismatch';
      }
      const verifiedAt = new Date().toISOString();
      const record = {
        verifiedAt,
        toolId: tool ? tool.id : null,
        toolName: tool ? tool.name : null,
        fileName: path.basename(resolvedPath),
        filePathRedacted: redactUserPath(resolvedPath),
        fileSize: stat.size,
        algorithm: algo.toUpperCase(),
        computedHash,
        expectedHash: targetExpected || null,
        hashSource,
        matchStatus,
      };
      repos.verifiedFiles.record(record);
      if (logger) {
        const lvl = matchStatus === 'mismatch' ? 'error' : 'info';
        logger.log(lvl, 'hash-verify', `File hash verification (${record.algorithm}) for ${record.fileName}: ${matchStatus}`, {
          toolId: record.toolId,
          size: record.fileSize,
        });
      }
      return { ok: true, result: record };
    } catch (err) {
      return { ok: false, error: `Failed to compute file hash: ${err.message}` };
    }
  }

  function downloadOfficialAsset({ toolId, downloadDir, onProgress }) {
    return new Promise((resolve) => {
      const tool = repos.tools.getById(toolId);
      if (!tool) {
        resolve({ ok: false, error: `Unknown tool: ${toolId}` });
        return;
      }
      if (!tool.primary_asset_url || !tool.primary_asset_name) {
        resolve({ ok: false, error: `${tool.name} has no direct official release artifact configured. Open the official release page instead.` });
        return;
      }

      let safeUrl;
      try {
        safeUrl = assertSafeDownloadUrl(tool.primary_asset_url);
      } catch (err) {
        resolve({ ok: false, error: err.message });
        return;
      }

      const targetDir = path.resolve(downloadDir && downloadDir.trim() ? downloadDir.trim() : defaultDownloadDir);
      try {
        fs.mkdirSync(targetDir, { recursive: true });
      } catch (err) {
        resolve({ ok: false, error: `Cannot create download directory: ${err.message}` });
        return;
      }

      const safeName = sanitizeFilename(tool.primary_asset_name);
      let finalPath;
      let tmpPath;
      try {
        finalPath = assertInsideDirectory(path.join(targetDir, safeName), targetDir);
        tmpPath = assertInsideDirectory(path.join(targetDir, `${safeName}.part`), targetDir);
      } catch (err) {
        resolve({ ok: false, error: err.message });
        return;
      }

      const cleanupTmp = () => {
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {
          // ignore
        }
      };

      const fetchWithRedirect = (url, redirectsLeft) => {
        let verifiedUrl;
        try {
          verifiedUrl = assertSafeDownloadUrl(url);
        } catch (err) {
          cleanupTmp();
          resolve({ ok: false, error: err.message });
          return;
        }

        const req = https.get(
          verifiedUrl,
          { headers: { 'User-Agent': 'iOS-Jailbreak-Assistant/1.0.0' }, timeout: 30000 },
          (res) => {
            if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
              res.resume();
              if (redirectsLeft <= 0) {
                cleanupTmp();
                resolve({ ok: false, error: 'Too many redirects while downloading artifact.' });
                return;
              }
              fetchWithRedirect(res.headers.location, redirectsLeft - 1);
              return;
            }
            if (res.statusCode !== 200) {
              res.resume();
              cleanupTmp();
              resolve({ ok: false, error: `Download failed with HTTP ${res.statusCode}.` });
              return;
            }

            const totalBytes = parseInt(res.headers['content-length'] || '', 10) || tool.primary_asset_size || 0;
            let receivedBytes = 0;
            const hash = crypto.createHash('sha256');
            const ws = fs.createWriteStream(tmpPath);
            let lastEmit = 0;

            res.on('data', (chunk) => {
              receivedBytes += chunk.length;
              hash.update(chunk);
              const now = Date.now();
              if (onProgress && (now - lastEmit > 120 || receivedBytes === totalBytes)) {
                lastEmit = now;
                onProgress({
                  toolId: tool.id,
                  fileName: safeName,
                  receivedBytes,
                  totalBytes,
                  percent: totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : null,
                });
              }
            });

            res.pipe(ws);

            ws.on('finish', () => {
              const computedSha256 = hash.digest('hex').toLowerCase();
              const expected = tool.primary_asset_sha256 ? tool.primary_asset_sha256.toLowerCase() : null;

              if (expected && computedSha256 !== expected) {
                cleanupTmp();
                if (logger) {
                  logger.error('download', `SHA-256 MISMATCH for ${safeName}; temporary file deleted!`, {
                    toolId: tool.id,
                    expected,
                    computedSha256,
                  });
                }
                resolve({
                  ok: false,
                  error: 'Integrity check FAILED: downloaded file SHA-256 does not match official upstream digest. File was removed for safety.',
                  computedSha256,
                  expectedSha256: expected,
                });
                return;
              }

              try {
                fs.renameSync(tmpPath, finalPath);
              } catch (err) {
                cleanupTmp();
                resolve({ ok: false, error: `Failed to save downloaded file: ${err.message}` });
                return;
              }

              const matchStatus = expected ? 'verified_match' : 'no_reference';
              repos.verifiedFiles.record({
                verifiedAt: new Date().toISOString(),
                toolId: tool.id,
                fileName: safeName,
                filePathRedacted: redactUserPath(finalPath),
                fileSize: receivedBytes,
                algorithm: 'SHA256',
                computedHash: computedSha256,
                expectedHash: expected,
                matchStatus,
              });

              if (logger) {
                logger.info('download', `Downloaded ${safeName} (${receivedBytes} bytes), integrity=${matchStatus}`, {
                  toolId: tool.id,
                });
              }

              resolve({
                ok: true,
                result: {
                  toolId: tool.id,
                  fileName: safeName,
                  savedPath: finalPath,
                  savedPathRedacted: redactUserPath(finalPath),
                  fileSize: receivedBytes,
                  computedSha256,
                  expectedSha256: expected,
                  matchStatus,
                  note: 'File was downloaded only and NOT executed.',
                },
              });
            });

            ws.on('error', (err) => {
              cleanupTmp();
              resolve({ ok: false, error: `Disk write error: ${err.message}` });
            });
          }
        );

        req.on('timeout', () => {
          req.destroy(new Error('Download request timed out.'));
        });
        req.on('error', (err) => {
          cleanupTmp();
          resolve({ ok: false, error: `Network error: ${err.message}` });
        });
      };

      fetchWithRedirect(safeUrl, 5);
    });
  }

  return {
    listTools: () => repos.tools.list(),
    listVerifiedFiles: (limit = 20) => repos.verifiedFiles.listRecent(limit),
    checkOneToolUpdate,
    checkAllUpdates,
    verifyLocalFile,
    downloadOfficialAsset,
  };
}

module.exports = { createToolManager, computeFileHash };
