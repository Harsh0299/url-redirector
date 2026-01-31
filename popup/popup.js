// DOM Elements
const currentUrlEl = document.getElementById('currentUrl');
const mappingsListEl = document.getElementById('mappingsList');
const emptyStateEl = document.getElementById('emptyState');
const settingsPanelEl = document.getElementById('settingsPanel');
const settingsMappingsListEl = document.getElementById('settingsMappingsList');
const mappingFormEl = document.getElementById('mappingForm');
const mappingFormElement = document.getElementById('mappingFormElement');
const formTitleEl = document.getElementById('formTitle');

// Captured URL elements
const capturedSectionEl = document.getElementById('capturedSection');
const capturedMappingNameEl = document.getElementById('capturedMappingName');
const capturedPathEl = document.getElementById('capturedPath');
const capturedQueryParamsSectionEl = document.getElementById('capturedQueryParamsSection');
const capturedQueryParamsEl = document.getElementById('capturedQueryParams');
const capturedTimeEl = document.getElementById('capturedTime');
const redirectPreviewEl = document.getElementById('redirectPreview');
const redirectCapturedBtn = document.getElementById('redirectCaptured');
const clearCapturedBtn = document.getElementById('clearCaptured');

// Buttons
const toggleSettingsBtn = document.getElementById('toggleSettings');
const closeSettingsBtn = document.getElementById('closeSettings');
const addMappingBtn = document.getElementById('addMapping');
const addFirstMappingBtn = document.getElementById('addFirstMapping');
const closeFormBtn = document.getElementById('closeForm');
const cancelFormBtn = document.getElementById('cancelForm');

// Form inputs
const mappingIdInput = document.getElementById('mappingId');
const mappingNameInput = document.getElementById('mappingName');
const sourceUrlInput = document.getElementById('sourceUrl');
const targetUrlInput = document.getElementById('targetUrl');

// State
let mappings = [];
let currentTabUrl = '';
let currentTabId = null;
let capturedUrlInfo = null;

// Initialize
document.addEventListener('DOMContentLoaded', init);

async function init() {
  await loadMappings();
  await getCurrentTabUrl();
  await checkCapturedUrl();
  renderMappings();
  setupEventListeners();
}

// Storage functions
async function loadMappings() {
  try {
    const result = await chrome.storage.sync.get(['mappings']);
    mappings = result.mappings || [];
  } catch (error) {
    console.error('Error loading mappings:', error);
    mappings = [];
  }
}

async function saveMappings() {
  try {
    await chrome.storage.sync.set({ mappings });
  } catch (error) {
    console.error('Error saving mappings:', error);
  }
}

// Get current tab URL
async function getCurrentTabUrl() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      currentTabId = tab.id;
      if (tab.url) {
        currentTabUrl = tab.url;
        currentUrlEl.textContent = currentTabUrl;
      } else {
        currentUrlEl.textContent = 'Unable to get current URL';
      }
    }
  } catch (error) {
    console.error('Error getting current tab:', error);
    currentUrlEl.textContent = 'Error getting URL';
  }
}

// Check for captured URL
async function checkCapturedUrl() {
  if (!currentTabId) return;
  
  try {
    // Also try to get directly from storage as backup
    const storageResult = await chrome.storage.local.get(['capturedUrls']);
    console.log('All captured URLs in storage:', storageResult.capturedUrls);
    console.log('Current tab ID:', currentTabId, 'Type:', typeof currentTabId);
    
    // Check both number and string keys
    const stored = storageResult.capturedUrls || {};
    const directFromStorage = stored[currentTabId] || stored[String(currentTabId)];
    console.log('Direct from storage for this tab:', directFromStorage);
    
    const response = await chrome.runtime.sendMessage({
      action: 'getCapturedUrl',
      tabId: currentTabId
    });
    
    console.log('getCapturedUrl response:', response);
    
    // Use response from background, or fallback to direct storage access
    if (response && response.success && response.captured) {
      capturedUrlInfo = response.captured;
    } else if (directFromStorage) {
      capturedUrlInfo = directFromStorage;
      console.log('Using direct storage fallback');
    }
    
    if (capturedUrlInfo) {
      console.log('=== CAPTURED URL INFO ===');
      console.log('Full URL:', capturedUrlInfo.url);
      console.log('Path:', capturedUrlInfo.path);
      console.log('Search:', capturedUrlInfo.search);
      console.log('Query params:', capturedUrlInfo.queryParams);
      renderCapturedUrl();
    } else {
      console.log('No captured URL found for tab:', currentTabId);
      capturedSectionEl.classList.add('hidden');
    }
  } catch (error) {
    console.error('Error checking captured URL:', error);
    capturedSectionEl.classList.add('hidden');
  }
}

// Render captured URL section
function renderCapturedUrl() {
  if (!capturedUrlInfo) {
    capturedSectionEl.classList.add('hidden');
    return;
  }
  
  console.log('Rendering captured URL:', capturedUrlInfo);
  
  capturedSectionEl.classList.remove('hidden');
  capturedMappingNameEl.textContent = capturedUrlInfo.mappingName || 'Captured URL';
  
  // Display path
  capturedPathEl.textContent = capturedUrlInfo.path || '/';
  
  // Display query params
  const queryParams = capturedUrlInfo.queryParams || {};
  const paramKeys = Object.keys(queryParams);
  
  console.log('Query params to render:', queryParams, 'Keys:', paramKeys);
  
  if (paramKeys.length > 0) {
    capturedQueryParamsSectionEl.classList.remove('hidden');
    capturedQueryParamsEl.innerHTML = paramKeys.map(key => {
      const value = queryParams[key];
      // Truncate long values for display
      const displayValue = value.length > 50 ? value.substring(0, 50) + '...' : value;
      return `
        <div class="query-param-item">
          <span class="query-param-key">${escapeHtml(key)}:</span>
          <span class="query-param-value" title="${escapeHtml(value)}">${escapeHtml(displayValue)}</span>
        </div>
      `;
    }).join('');
  } else {
    capturedQueryParamsSectionEl.classList.add('hidden');
  }
  
  // Show redirect preview
  try {
    const capturedUrl = new URL(capturedUrlInfo.url);
    const previewUrl = buildRedirectUrl(capturedUrl, capturedUrlInfo.target);
    redirectPreviewEl.textContent = previewUrl;
  } catch (e) {
    redirectPreviewEl.textContent = 'Error building URL';
  }
  
  // Format time
  const capturedDate = new Date(capturedUrlInfo.timestamp);
  const timeAgo = getTimeAgo(capturedDate);
  capturedTimeEl.textContent = `Captured ${timeAgo}`;
}

// Get time ago string
function getTimeAgo(date) {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  
  if (seconds < 60) return 'just now';
  if (seconds < 120) return '1 minute ago';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`;
  if (seconds < 7200) return '1 hour ago';
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
  return capturedDate.toLocaleString();
}

// Check if current URL matches a source domain
function isMatchingSource(sourceHost) {
  try {
    const currentUrl = new URL(currentTabUrl);
    const currentHost = currentUrl.host.toLowerCase();
    const source = sourceHost.toLowerCase();
    
    // Exact match or subdomain match
    return currentHost === source || currentHost.endsWith('.' + source);
  } catch {
    return false;
  }
}

// Render mappings list
function renderMappings() {
  if (mappings.length === 0) {
    mappingsListEl.innerHTML = '';
    emptyStateEl.classList.remove('hidden');
    return;
  }

  emptyStateEl.classList.add('hidden');
  
  mappingsListEl.innerHTML = mappings.map(mapping => {
    return `
      <div class="mapping-item" data-id="${mapping.id}">
        <div class="mapping-info">
          <div class="mapping-name">${escapeHtml(mapping.name)}</div>
          <div class="mapping-urls">
            <span>${escapeHtml(mapping.source)}</span>
            <span class="arrow">→</span>
            <span>${escapeHtml(mapping.target)}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// Handle redirect from current URL (supports Ctrl+click for new tab)
async function handleRedirect(mappingId, openInNewTab = false) {
  const mapping = mappings.find(m => m.id === mappingId);
  if (!mapping) return;

  try {
    const currentUrl = new URL(currentTabUrl);
    const newUrl = buildRedirectUrl(currentUrl, mapping.target);
    
    if (openInNewTab) {
      // Open in new tab
      await chrome.tabs.create({ url: newUrl });
    } else {
      // Update the current tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.update(tab.id, { url: newUrl });
    }
    
    // Close popup
    window.close();
  } catch (error) {
    console.error('Error redirecting:', error);
    alert('Error redirecting: ' + error.message);
  }
}

// Render settings mappings list
function renderSettingsMappings() {
  if (mappings.length === 0) {
    settingsMappingsListEl.innerHTML = '<p style="color: #6b7280; text-align: center; padding: 16px;">No mappings yet</p>';
    return;
  }

  settingsMappingsListEl.innerHTML = mappings.map(mapping => `
    <div class="settings-mapping-item" data-id="${mapping.id}">
      <div class="settings-mapping-info">
        <div class="settings-mapping-name">${escapeHtml(mapping.name)}</div>
        <div class="settings-mapping-urls">${escapeHtml(mapping.source)} → ${escapeHtml(mapping.target)}</div>
      </div>
      <div class="settings-mapping-actions">
        <button class="btn-icon btn-edit" data-id="${mapping.id}" title="Edit">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
          </svg>
        </button>
        <button class="btn-icon btn-delete" data-id="${mapping.id}" title="Delete" style="color: #dc2626;">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      </div>
    </div>
  `).join('');

  // Add click handlers
  settingsMappingsListEl.querySelectorAll('.btn-edit').forEach(btn => {
    btn.addEventListener('click', () => openEditForm(btn.dataset.id));
  });

  settingsMappingsListEl.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteMapping(btn.dataset.id));
  });
}

// Handle redirect from captured URL (supports Ctrl+click for new tab)
async function handleCapturedRedirect(openInNewTab = false) {
  if (!capturedUrlInfo) return;
  
  try {
    console.log('Captured URL info:', capturedUrlInfo);
    console.log('Original URL:', capturedUrlInfo.url);
    console.log('Open in new tab:', openInNewTab);
    
    // Use pre-built redirect URL if available, otherwise build it
    let newUrl = capturedUrlInfo.redirectUrl;
    if (!newUrl) {
      const capturedUrl = new URL(capturedUrlInfo.url);
      newUrl = buildRedirectUrl(capturedUrl, capturedUrlInfo.target);
    }
    console.log('Redirect URL:', newUrl);
    
    // Clear the captured URL first
    await clearCapturedUrl();
    
    if (openInNewTab) {
      // Open in new tab
      await chrome.tabs.create({ url: newUrl });
    } else {
      // Update the current tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.update(tab.id, { url: newUrl });
    }
    
    // Close popup
    window.close();
  } catch (error) {
    console.error('Error redirecting captured URL:', error);
    alert('Error redirecting: ' + error.message);
  }
}

// Build redirect URL
function buildRedirectUrl(sourceUrl, targetHost) {
  // Determine protocol (use http for localhost, https otherwise)
  const protocol = targetHost.includes('localhost') || targetHost.match(/^127\./) || targetHost.match(/^192\.168\./) 
    ? 'http:' 
    : 'https:';
  
  // Construct new URL preserving path, query params, and hash
  return `${protocol}//${targetHost}${sourceUrl.pathname}${sourceUrl.search}${sourceUrl.hash}`;
}

// Clear captured URL
async function clearCapturedUrl() {
  if (!currentTabId) return;
  
  try {
    await chrome.runtime.sendMessage({
      action: 'clearCapturedUrl',
      tabId: currentTabId
    });
    
    capturedUrlInfo = null;
    capturedSectionEl.classList.add('hidden');
  } catch (error) {
    console.error('Error clearing captured URL:', error);
  }
}

// Setup event listeners
function setupEventListeners() {
  // Toggle settings panel
  toggleSettingsBtn.addEventListener('click', () => {
    settingsPanelEl.classList.toggle('visible');
    mappingFormEl.classList.remove('visible');
    if (settingsPanelEl.classList.contains('visible')) {
      renderSettingsMappings();
    }
  });

  closeSettingsBtn.addEventListener('click', () => {
    settingsPanelEl.classList.remove('visible');
  });

  // Add mapping buttons
  addMappingBtn.addEventListener('click', openAddForm);
  addFirstMappingBtn.addEventListener('click', openAddForm);

  // Close form buttons
  closeFormBtn.addEventListener('click', closeForm);
  cancelFormBtn.addEventListener('click', closeForm);

  // Form submit
  mappingFormElement.addEventListener('submit', handleFormSubmit);
  
  // Captured URL buttons (with Ctrl+click support for new tab)
  redirectCapturedBtn.addEventListener('click', (e) => {
    const openInNewTab = e.ctrlKey || e.metaKey;
    handleCapturedRedirect(openInNewTab);
  });
  clearCapturedBtn.addEventListener('click', clearCapturedUrl);
}

// Open add form
function openAddForm() {
  formTitleEl.textContent = 'Add Mapping';
  mappingIdInput.value = '';
  mappingNameInput.value = '';
  sourceUrlInput.value = '';
  targetUrlInput.value = '';
  
  settingsPanelEl.classList.remove('visible');
  mappingFormEl.classList.add('visible');
  mappingNameInput.focus();
}

// Open edit form
function openEditForm(mappingId) {
  const mapping = mappings.find(m => m.id === mappingId);
  if (!mapping) return;

  formTitleEl.textContent = 'Edit Mapping';
  mappingIdInput.value = mapping.id;
  mappingNameInput.value = mapping.name;
  sourceUrlInput.value = mapping.source;
  targetUrlInput.value = mapping.target;

  settingsPanelEl.classList.remove('visible');
  mappingFormEl.classList.add('visible');
  mappingNameInput.focus();
}

// Close form
function closeForm() {
  mappingFormEl.classList.remove('visible');
  settingsPanelEl.classList.add('visible');
  renderSettingsMappings();
}

// Handle form submit
async function handleFormSubmit(e) {
  e.preventDefault();

  const id = mappingIdInput.value || generateId();
  const name = mappingNameInput.value.trim();
  const source = cleanUrl(sourceUrlInput.value.trim());
  const target = cleanUrl(targetUrlInput.value.trim());

  if (!name || !source || !target) {
    alert('Please fill in all fields');
    return;
  }

  const mapping = { id, name, source, target };

  if (mappingIdInput.value) {
    // Update existing
    const index = mappings.findIndex(m => m.id === id);
    if (index !== -1) {
      mappings[index] = mapping;
    }
  } else {
    // Add new
    mappings.push(mapping);
  }

  await saveMappings();
  renderMappings();
  closeForm();
}

// Delete mapping
async function deleteMapping(mappingId) {
  if (!confirm('Are you sure you want to delete this mapping?')) {
    return;
  }

  mappings = mappings.filter(m => m.id !== mappingId);
  await saveMappings();
  renderMappings();
  renderSettingsMappings();
}

// Utility functions
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function cleanUrl(url) {
  // Remove protocol if present
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
