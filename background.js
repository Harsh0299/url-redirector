// Background service worker for URL Redirect Helper extension

// Store for captured URLs (tabId -> captured URL info)
const capturedUrls = new Map();

// Listen for extension installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.storage.sync.get(['mappings'], (result) => {
      if (!result.mappings) {
        chrome.storage.sync.set({ mappings: [] });
      }
    });
    console.log('URL Redirect Helper extension installed');
  } else if (details.reason === 'update') {
    console.log('URL Redirect Helper extension updated to version', chrome.runtime.getManifest().version);
  }
});

// Use webRequest to capture ALL requests including redirects
chrome.webRequest.onBeforeRequest.addListener(
  async (details) => {
    // Only track main frame requests (not iframes, images, etc.)
    if (details.type !== 'main_frame') return;

    try {
      const url = new URL(details.url);
      const host = url.host.toLowerCase();

      // Skip localhost and local IPs
      if (host.includes('localhost') || host.startsWith('127.') || host.startsWith('192.168.')) {
        return;
      }

      // Get mappings from storage
      const result = await chrome.storage.sync.get(['mappings']);
      const mappings = result.mappings || [];

      // Check if this URL matches any source domain
      for (const mapping of mappings) {
        const sourceHost = mapping.source.toLowerCase();

        if (host === sourceHost || host.endsWith('.' + sourceHost)) {
          // Parse query params
          const queryParams = {};
          url.searchParams.forEach((value, key) => {
            queryParams[key] = value;
          });

          const hasQueryParams = Object.keys(queryParams).length > 0;

          console.log('=== URL CAPTURED ===');
          console.log('Full URL:', details.url);
          console.log('Path:', url.pathname);
          console.log('Search:', url.search);
          console.log('Query params:', queryParams);
          console.log('Has query params:', hasQueryParams);

          // Get existing capture for this tab
          const existingCapture = capturedUrls.get(details.tabId);

          // Only update if:
          // 1. No existing capture, OR
          // 2. New URL has query params (prefer URLs with query params), OR
          // 3. Existing capture has no query params
          const existingHasParams = existingCapture && existingCapture.queryParams &&
            Object.keys(existingCapture.queryParams).length > 0;

          if (existingHasParams && !hasQueryParams) {
            console.log('Skipping - keeping existing URL with query params');
            return;
          }

          // Build the redirect URL
          const targetHost = mapping.target;
          const protocol = targetHost.includes('localhost') || targetHost.match(/^127\./) || targetHost.match(/^192\.168\./)
            ? 'http:'
            : 'https:';
          const redirectUrl = `${protocol}//${targetHost}${url.pathname}${url.search}${url.hash}`;

          // Capture this URL
          const captureInfo = {
            url: details.url,
            path: url.pathname,
            search: url.search,
            queryParams: queryParams,
            redirectUrl: redirectUrl,
            timestamp: Date.now(),
            mappingId: mapping.id,
            mappingName: mapping.name,
            source: mapping.source,
            target: mapping.target
          };

          capturedUrls.set(details.tabId, captureInfo);
          await saveCapturedUrl(details.tabId, captureInfo);

          // Update badge
          chrome.action.setBadgeText({ text: '!', tabId: details.tabId });
          chrome.action.setBadgeBackgroundColor({ color: '#10b981', tabId: details.tabId });

          // Show confirmation modal if URL has query params
          if (hasQueryParams) {
            setTimeout(() => {
              showConfirmationModal(details.tabId, captureInfo);
            }, 1000);
          }

          console.log('URL captured successfully');
          break;
        }
      }
    } catch (error) {
      console.error('Error in onBeforeRequest:', error);
    }
  },
  { urls: ["<all_urls>"] }
);

// Show confirmation modal using scripting API
async function showConfirmationModal(tabId, captureInfo) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: (info) => {
        // Remove any existing modal
        const existingModal = document.getElementById('url-redirect-modal');
        if (existingModal) existingModal.remove();

        // Create modal overlay
        const overlay = document.createElement('div');
        overlay.id = 'url-redirect-modal';
        overlay.style.cssText = `
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0, 0, 0, 0.5);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 999999;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          overflow-y: auto;
        `;

        // Create modal content
        const modal = document.createElement('div');
        modal.style.cssText = `
          background: white;
          border-radius: 12px;
          padding: 24px;
          max-width: 450px;
          width: 90%;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        `;

        // Parse query params for display (escape HTML for safety)
        const escapeHtml = (s) => String(s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
        const params = Object.entries(info.queryParams || {});
        const paramsHtml = params.length > 0
          ? params.map(([k, v]) => `<div style="display: flex; align-items: flex-start; gap: 8px; padding: 4px 0; font-size: 10px; font-family: monospace;">
              <span style="color: #065f46; font-weight: 600;font-size: 10px;">${escapeHtml(k)}:</span>
              <span style="color: #047857; word-break: break-word; flex: 1; font-size: 10px;">${escapeHtml(v).length > 50 ? escapeHtml(v).substring(0, 50) + '...' : escapeHtml(v)}</span>
              <button type="button" class="copy-param-btn" data-param-key="${escapeHtml(k)}" title="Copy value" style="padding: 2px 6px; border: none; background: #e5e7eb; border-radius: 4px; cursor: pointer; font-size: 10px;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
            </div>`).join('')
          : '<span style="color: #6b7280;">None</span>';

        modal.innerHTML = `
          <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 16px;">
            <div style="width: 40px; height: 40px; background: #ecfdf5; border-radius: 50%; display: flex; align-items: center; justify-content: center;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
            </div>
            <div>
              <h2 style="margin: 0; font-size: 18px; color: #111827;">URL Captured!</h2>
              <p style="margin: 4px 0 0 0; font-size: 13px; color: #6b7280;">${info.mappingName}</p>
            </div>
          </div>
          
          <div style="background: #f9fafb; border-radius: 8px; padding: 12px; margin-bottom: 16px; max-height: 100px; overflow-y: auto;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
              <span style="font-size: 12px; color: #6b7280;">Captured URL</span>
              <button type="button" id="url-redirect-copy-captured-url" title="Copy URL" style="padding: 4px 8px; border: none; background: #6b7280; color: white; border-radius: 6px; cursor: pointer; font-size: 12px; display: flex; align-items: center; gap: 4px;">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
              </button>
            </div>
            <div style="font-size: 12px; color: #111827; font-family: monospace; word-break: break-all;">${escapeHtml(info.url)}</div>
          </div>

          <div style="background: #f0f9ff; border-radius: 8px; padding: 12px; margin-bottom: 20px;max-height: 100px; overflow-y: auto;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
              <span style="font-size: 12px; color: #0369a1;">Will redirect to</span>
              <button type="button" id="url-redirect-copy-url" title="Copy URL" style="padding: 4px 8px; border: none; background: #0ea5e9; color: white; border-radius: 6px; cursor: pointer; font-size: 12px; display: flex; align-items: center; gap: 4px;">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
              </button>
            </div>
            <div style="font-size: 12px; color: #0c4a6e; font-family: monospace; word-break: break-all;">${info.redirectUrl}</div>
          </div>
          <div style="background: #ecfdf5; border-radius: 8px; padding: 12px; margin-bottom: 16px; border: 1px solid #10b981;">
            <div style="font-size: 12px; color: #065f46; margin-bottom: 8px; font-weight: 600;">Query Parameters (${params.length})</div>
            <div>${paramsHtml}</div>
          </div>
          
          <div style="display: flex; gap: 12px;">
            <button id="url-redirect-cancel" style="
              flex: 1;
              padding: 12px 16px;
              border: 1px solid #d1d5db;
              background: white;
              border-radius: 8px;
              font-size: 14px;
              font-weight: 500;
              color: #374151;
              cursor: pointer;
            ">Cancel</button>
            <button id="url-redirect-same-tab" style="
              flex: 1;
              padding: 12px 16px;
              border: none;
              background: #3b82f6;
              border-radius: 8px;
              font-size: 14px;
              font-weight: 500;
              color: white;
              cursor: pointer;
            ">Same Tab</button>
            <button id="url-redirect-new-tab" style="
              flex: 1;
              padding: 12px 16px;
              border: none;
              background: #10b981;
              border-radius: 8px;
              font-size: 14px;
              font-weight: 500;
              color: white;
              cursor: pointer;
            ">New Tab</button>
          </div>
        `;

        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        // Add event listeners
        document.getElementById('url-redirect-cancel').addEventListener('click', () => {
          overlay.remove();
        });

        document.getElementById('url-redirect-same-tab').addEventListener('click', () => {
          window.location.href = info.redirectUrl;
        });

        document.getElementById('url-redirect-new-tab').addEventListener('click', () => {
          window.open(info.redirectUrl, '_blank');
          overlay.remove();
        });

        // Copy captured URL button
        document.getElementById('url-redirect-copy-captured-url').addEventListener('click', () => {
          navigator.clipboard.writeText(info.url).then(() => {
            const btn = document.getElementById('url-redirect-copy-captured-url');
            const origHtml = btn.innerHTML;
            btn.textContent = 'Copied!';
            setTimeout(() => { btn.innerHTML = origHtml; }, 1500);
          });
        });

        // Copy redirect URL button
        document.getElementById('url-redirect-copy-url').addEventListener('click', () => {
          navigator.clipboard.writeText(info.redirectUrl).then(() => {
            const btn = document.getElementById('url-redirect-copy-url');
            const origHtml = btn.innerHTML;
            btn.textContent = 'Copied!';
            setTimeout(() => { btn.innerHTML = origHtml; }, 1500);
          });
        });

        // Copy param value buttons
        overlay.querySelectorAll('.copy-param-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const key = btn.getAttribute('data-param-key');
            const value = key && info.queryParams ? info.queryParams[key] : null;
            if (value != null) {
              navigator.clipboard.writeText(value).then(() => {
                const origText = btn.textContent;
                btn.textContent = 'Copied!';
                setTimeout(() => { btn.textContent = origText; }, 1500);
              });
            }
          });
        });

        // Close on overlay click
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) overlay.remove();
        });

        // Close on Escape key
        document.addEventListener('keydown', function escHandler(e) {
          if (e.key === 'Escape') {
            overlay.remove();
            document.removeEventListener('keydown', escHandler);
          }
        });
      },
      args: [captureInfo]
    });
  } catch (error) {
    console.log('Could not show modal:', error.message);
  }
}

// Save captured URL to storage
async function saveCapturedUrl(tabId, captureInfo) {
  try {
    const result = await chrome.storage.local.get(['capturedUrls']);
    const stored = result.capturedUrls || {};
    // Use string key for consistency
    stored[String(tabId)] = captureInfo;
    await chrome.storage.local.set({ capturedUrls: stored });
    console.log('Saved to storage with key:', String(tabId), 'Data:', captureInfo);
  } catch (error) {
    console.error('Error saving captured URL:', error);
  }
}

// Clean up when tab is closed
chrome.tabs.onRemoved.addListener(async (tabId) => {
  capturedUrls.delete(tabId);

  try {
    const result = await chrome.storage.local.get(['capturedUrls']);
    const stored = result.capturedUrls || {};
    delete stored[String(tabId)];
    await chrome.storage.local.set({ capturedUrls: stored });
  } catch (error) {
    console.error('Error cleaning up captured URL:', error);
  }
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Message received:', request.action);

  if (request.action === 'getCapturedUrl') {
    const tabId = request.tabId;
    const captured = capturedUrls.get(tabId);

    console.log('Getting captured URL for tab:', tabId);
    console.log('In-memory capture:', captured);

    if (captured) {
      sendResponse({ success: true, captured });
    } else {
      // Try to get from storage (check both number and string keys)
      chrome.storage.local.get(['capturedUrls'], (result) => {
        const stored = result.capturedUrls || {};
        console.log('Storage captured URLs:', stored);
        const fromStorage = stored[tabId] || stored[String(tabId)];
        if (fromStorage) {
          capturedUrls.set(tabId, fromStorage);
          sendResponse({ success: true, captured: fromStorage });
        } else {
          sendResponse({ success: false });
        }
      });
      return true;
    }
  } else if (request.action === 'clearCapturedUrl') {
    const tabId = request.tabId;
    capturedUrls.delete(tabId);

    chrome.storage.local.get(['capturedUrls'], (result) => {
      const stored = result.capturedUrls || {};
      delete stored[String(tabId)];
      chrome.storage.local.set({ capturedUrls: stored });
      chrome.action.setBadgeText({ text: '', tabId });
      sendResponse({ success: true });
    });
    return true;
  } else if (request.action === 'redirect') {
    // Handle redirect request (same tab or new tab)
    if (request.newTab) {
      chrome.tabs.create({ url: request.url });
    } else {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.update(tabs[0].id, { url: request.url });
        }
      });
    }
    sendResponse({ success: true });
    return true;
  }

  return false;
});
