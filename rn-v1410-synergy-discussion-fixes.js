(() => {
  if (window.__rnV1410SynergyDiscussionFixes) return;
  window.__rnV1410SynergyDiscussionFixes = true;

  const STYLE_ID = 'rn-v1410-synergy-discussion-layout';
  const COMMENT_CACHE_TTL = 3 * 60 * 1000;

  function addStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #synergiesPage .rn-notebook-synergy-edit-actions {
        display:flex!important;align-items:center!important;justify-content:flex-end!important;
        flex-wrap:wrap!important;gap:6px!important;width:100%!important;box-sizing:border-box!important;
        margin:6px 0 7px!important;
      }
      #synergiesPage .rn-notebook-synergy-edit-actions>.rn-notebook-submit,
      #synergiesPage .rn-notebook-synergy-edit-actions>.rn-notebook-submitted-status,
      #synergiesPage .rn-notebook-synergy-edit-actions>.edit-btn {margin:0!important}
      #synergiesPage .rn-synergy-community-submit-actions {
        display:flex!important;align-items:center!important;justify-content:flex-end!important;
        flex-wrap:wrap!important;gap:6px!important;width:100%!important;box-sizing:border-box!important;
        margin:6px 0 7px!important;
      }
      #synergiesPage .rn-synergy-community-submit-actions>button {margin:0!important}
      #synergiesPage .rn-post-points.rn-post-total-points {
        display:inline-flex!important;align-items:baseline!important;gap:4px!important;margin-left:auto!important;
        padding:4px 8px!important;border:1px solid #6b6749!important;border-radius:6px!important;
        background:#3b3e32!important;color:#f5df8b!important;white-space:nowrap!important;
      }
      #synergiesPage .rn-post-points.rn-post-total-points strong {
        color:inherit!important;font-size:12px!important;font-weight:950!important;
      }
      #synergiesPage .rn-post-points.rn-post-total-points span {
        color:inherit!important;font-size:7px!important;font-weight:950!important;
      }
      #synergiesPage .rn-synergy-community-points {
        display:inline-flex!important;align-items:baseline!important;gap:4px!important;margin-left:auto!important;
        padding:0!important;border:0!important;border-radius:0!important;background:transparent!important;
        box-shadow:none!important;color:#b5c0cb!important;font-size:8px!important;font-weight:750!important;
      }
      #synergiesPage .rn-synergy-entry .rn-synergy-contribution-points {
        display:inline-flex!important;align-items:baseline!important;gap:4px!important;margin-left:auto!important;
        padding:0!important;border:0!important;border-radius:0!important;background:transparent!important;
        box-shadow:none!important;color:#b5c0cb!important;font-size:8px!important;font-weight:750!important;
      }
      /* Keep the WITH + teammate portrait + name grouped at the right edge in
         every My Notebook synergy entry, not only Official Team-Up entries. */
      #synergiesPage .rn-synergy-team-entry-header {
        display:flex!important;align-items:center!important;justify-content:flex-end!important;
        flex-wrap:wrap!important;gap:8px!important;width:100%!important;min-width:0!important;
        align-self:stretch!important;box-sizing:border-box!important;
      }
      #synergiesPage .rn-synergy-team-entry-header>.rn-synergy-team-identity {
        display:flex!important;align-items:center!important;justify-content:flex-end!important;
        gap:6px!important;margin:0!important;padding:0!important;
        min-width:0!important;max-width:100%!important;flex:0 0 100%!important;width:100%!important;
        box-sizing:border-box!important;text-align:right!important;white-space:nowrap!important;
      }
      #synergiesPage .rn-synergy-team-entry .rn-post-points:not(.rn-synergy-total-points),
      #synergiesPage .rn-synergy-team-entry .points-badge:not(.rn-synergy-total-points),
      #synergiesPage .rn-synergy-team-entry .rn-synergy-contribution-points {
        display:inline-flex!important;align-items:baseline!important;gap:4px!important;margin-left:auto!important;
        padding:0!important;border:0!important;border-radius:0!important;background:transparent!important;
        box-shadow:none!important;color:#b5c0cb!important;font-size:8px!important;font-weight:750!important;
        white-space:nowrap!important;
      }
      #synergiesPage .rn-synergy-team-entry .rn-post-points:not(.rn-synergy-total-points) strong,
      #synergiesPage .rn-synergy-team-entry .rn-post-points:not(.rn-synergy-total-points) span {
        color:inherit!important;font-size:8px!important;font-weight:750!important;
      }
      #synergiesPage .rn-synergy-entry-action-row {
        display:flex!important;align-items:center!important;justify-content:flex-end!important;
        flex-wrap:wrap!important;width:100%!important;box-sizing:border-box!important;
        margin:5px 0 6px!important;
      }
      #synergiesPage .rn-synergy-entry-action-row .rn-notebook-synergy-edit-actions {
        display:flex!important;align-items:center!important;justify-content:flex-end!important;
        flex-wrap:wrap!important;gap:6px!important;width:100%!important;margin:0!important;
      }
      #synergiesPage .combo-card .points-badge,
      #synergiesPage .synergy-post .points-badge,
      #synergiesPage .synergy-match-card .points-badge {
        display:inline!important;margin-left:auto!important;padding:0!important;border:0!important;
        border-radius:0!important;background:transparent!important;box-shadow:none!important;
        color:#aebbc7!important;font-size:8px!important;font-weight:750!important;
      }
      .rn-comment-delete.rn-comment-trash {
        display:inline-grid!important;place-items:center!important;flex:0 0 24px!important;
        width:24px!important;height:24px!important;margin-left:auto!important;padding:4px!important;
        border:1px solid #815b5b!important;border-radius:5px!important;background:#432d32!important;
        color:#f2b9b9!important;cursor:pointer!important;
      }
      .rn-comment-delete.rn-comment-trash:hover {
        border-color:#e18c8c!important;background:#5a353b!important;color:#fff!important;
      }
      .rn-comment-delete.rn-comment-trash svg {
        display:block!important;width:14px!important;height:14px!important;fill:none!important;
        stroke:currentColor!important;stroke-width:1.7!important;stroke-linecap:round!important;
        stroke-linejoin:round!important;pointer-events:none!important;
      }
      .rn-comment-delete.rn-comment-trash:disabled {opacity:.5!important;cursor:default!important}
    `;
    document.head.appendChild(style);
  }

  function normalizeText(node) {
    return String(node?.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function placeTotalPoints(card, header) {
    if (!header) return;
    let badge = card.querySelector('.rn-post-points');
    if (badge) {
      badge.classList.add('rn-post-total-points');
      if (!header.contains(badge)) header.appendChild(badge);
      return;
    }
    const plainTotal = card.querySelector('.rn-synergy-community-points');
    const totalText = normalizeText(plainTotal);
    if (!totalText || header.querySelector('.rn-post-total-points')) return;
    badge = document.createElement('span');
    badge.className = 'rn-post-points rn-post-total-points';
    badge.textContent = totalText;
    header.appendChild(badge);
  }

  function alignNotebookSynergyIdentity(entry) {
    const header = entry?.querySelector(':scope > .rn-synergy-team-entry-header');
    const identity = header?.querySelector('.rn-synergy-team-identity');
    if (!header || !identity) return;

    // Flatten the identity row out of any wrapper that may constrain its width.
    if (identity.parentElement !== header) header.appendChild(identity);
    const set = (node, property, value) => node.style.setProperty(property,value,'important');
    set(header,'display','flex');
    set(header,'flex-wrap','wrap');
    set(header,'justify-content','flex-end');
    set(header,'align-self','stretch');
    set(header,'width','100%');
    set(header,'min-width','0');
    set(header,'box-sizing','border-box');
    set(identity,'display','flex');
    set(identity,'flex','0 0 100%');
    set(identity,'width','100%');
    set(identity,'max-width','100%');
    set(identity,'box-sizing','border-box');
    set(identity,'align-items','center');
    set(identity,'justify-content','flex-end');
    set(identity,'margin-left','0');
    set(identity,'margin-right','0');
    set(identity,'text-align','right');
    set(identity,'white-space','nowrap');
  }

  function applyCardLayout(card) {
    if (!card || !card.isConnected) return;

    // My Notebook renders an aggregate suggestion card containing several
    // individual Synergy entries. Put each entry's Submit/Edit controls below
    // its description, not inside the lower source/vote footer.
    const entries = [...card.querySelectorAll('.rn-synergy-team-entry')];
    if (entries.length) {
      entries.forEach(entry => {
        alignNotebookSynergyIdentity(entry);
        const description = entry.querySelector('.rn-synergy-entry-description, .rn-post-description, .combo-reason');
        const actionPair = entry.querySelector('.rn-notebook-synergy-edit-actions');
        if (!description || !actionPair) return;

        let actionRow = entry.querySelector(':scope > .rn-synergy-entry-action-row');
        if (!actionRow) {
          actionRow = document.createElement('div');
          actionRow.className = 'rn-synergy-entry-action-row';
        }
        if (actionRow.previousElementSibling !== description) {
          description.insertAdjacentElement('afterend', actionRow);
        }
        const previousHost = actionPair.parentElement;
        if (previousHost !== actionRow) actionRow.appendChild(actionPair);
        if (previousHost && previousHost !== actionRow &&
            previousHost.classList?.contains('reason-actions') &&
            !previousHost.children.length && !previousHost.textContent.trim()) {
          previousHost.remove();
        }
      });
      return;
    }

    const header = card.querySelector('.rn-post-header');
    placeTotalPoints(card, header);
    const description = card.querySelector('.rn-post-description, .combo-reason');
    const communityActions = card.querySelector('.rn-synergy-community-submit-actions');
    if (description && communityActions && communityActions.previousElementSibling !== description) {
      description.insertAdjacentElement('afterend', communityActions);
    }
  }

  function applySynergyLayouts(root = document) {
    const scope = root && root.querySelectorAll ? root : document;
    if (scope.matches?.('#synergiesPage .synergy-post, #synergiesPage .synergy-match-card')) {
      applyCardLayout(scope);
    }
    scope.querySelectorAll?.('#synergiesPage .synergy-post, #synergiesPage .synergy-match-card')
      .forEach(applyCardLayout);
  }

  function installLayoutObserver() {
    const root = document.getElementById('synergiesPage');
    if (!root || root.dataset.rnV1410LayoutObserver === 'true') return;
    root.dataset.rnV1410LayoutObserver = 'true';
    applySynergyLayouts(root);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes || []) {
          if (node.nodeType === 1) applySynergyLayouts(node);
        }
        if (record.target?.nodeType === 1) {
          applyCardLayout(record.target.closest?.('.synergy-post, .synergy-match-card'));
        }
      }
    });
    observer.observe(root, { childList:true, subtree:true });
  }

  function installTrashIcons() {
    const selector = '[data-community-comment-delete]';
    function decorate(root) {
      const scope = root && root.querySelectorAll ? root : document;
      const buttons = [
        ...(scope.matches?.(selector) ? [scope] : []),
        ...scope.querySelectorAll(selector)
      ];
      buttons.forEach(button => {
        if (button.dataset.rnTrashIcon === 'true') return;
        button.dataset.rnTrashIcon = 'true';
        button.classList.add('rn-comment-trash');
        button.setAttribute('aria-label', 'Delete comment');
        button.setAttribute('title', 'Delete this comment');
        button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg>';
      });
    }
    decorate(document);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes || []) {
          if (node.nodeType === 1) decorate(node);
        }
      }
    });
    observer.observe(document.body || document.documentElement, { childList:true, subtree:true });
  }

  function installDiscussionCache() {
    const api = window.__rnCommunityCommentsApi;
    if (!api || api.__rnV1410Cached) return false;

    const commentCache = new Map();
    const ownerCache = new Map();
    const countCache = new Map();

    function invalidate() {
      commentCache.clear();
      ownerCache.clear();
      countCache.clear();
    }

    function signature(values) {
      return [...new Set((values || []).map(value => String(value || '').trim()).filter(Boolean))]
        .sort().join('\u001f');
    }

    function cached(map, key, loader) {
      const existing = map.get(key);
      if (existing && (existing.pending || existing.expiresAt > Date.now())) return existing.promise;
      const entry = { pending:true, expiresAt:Date.now() + COMMENT_CACHE_TTL, promise:null };
      entry.promise = Promise.resolve().then(loader).then(result => {
        if (result?.error) {
          map.delete(key);
          return result;
        }
        entry.pending = false;
        entry.expiresAt = Date.now() + COMMENT_CACHE_TTL;
        return result;
      }).catch(error => {
        map.delete(key);
        throw error;
      });
      map.set(key, entry);
      return entry.promise;
    }

    const originalLoad = api.load.bind(api);
    const originalLoadOwnedIds = api.loadOwnedIds?.bind(api);
    const originalLoadCounts = api.loadCounts?.bind(api);

    api.load = (threadKey, aliases = []) => {
      const key = signature([threadKey, ...(aliases || [])]);
      return cached(commentCache, key, () => originalLoad(threadKey, aliases));
    };
    if (originalLoadOwnedIds) {
      api.loadOwnedIds = threadKeys => {
        const key = signature(threadKeys);
        return cached(ownerCache, key, () => originalLoadOwnedIds(threadKeys));
      };
    }
    if (originalLoadCounts) {
      api.loadCounts = threadKeys => {
        const key = signature(threadKeys);
        return cached(countCache, key, () => originalLoadCounts(threadKeys));
      };
    }

    window.addEventListener('rn-community-comments-changed', invalidate, true);
    window.addEventListener('rn-account-state-changed', invalidate, true);
    api.__rnV1410Cached = true;
    return true;
  }

  function install() {
    addStyles();
    installLayoutObserver();
    installTrashIcons();
    installDiscussionCache();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once:true });
  } else {
    install();
  }
})();