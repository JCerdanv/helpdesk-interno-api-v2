// src/config/swagger-custom.ts
// review: Script personalizado para Swagger UI: bóveda multi-sesión JWT por rol, filtro dinámico de endpoints y mejoras visuales UX

export const swaggerCustomJsStr = `
(function () {
  const VAULT_KEY = 'helpdesk_swagger_vault_v1';
  const ACTIVE_USER_KEY = 'helpdesk_swagger_active_user_v1';
  const TICKET_REF_KEY = 'helpdesk_active_ticket';

  function decodeJwtPayload(token) {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join(''),
      );
      return JSON.parse(json);
    } catch {
      return null;
    }
  }

  function getSessionsVault() {
    try {
      return JSON.parse(localStorage.getItem(VAULT_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveSessionsVault(vault) {
    localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
  }

  function getCurrentUserId() {
    return localStorage.getItem(ACTIVE_USER_KEY) || '';
  }

  function setCurrentUserId(userId) {
    if (userId) {
      localStorage.setItem(ACTIVE_USER_KEY, userId);
    } else {
      localStorage.removeItem(ACTIVE_USER_KEY);
    }
  }

  function getActiveSession() {
    const userId = getCurrentUserId();
    if (!userId) return null;
    const vault = getSessionsVault();
    return vault[userId] || null;
  }

  function applySwaggerAuth(token) {
    if (!window.ui) return;
    if (token) {
      window.ui.preauthorizeApiKey('bearer', token);
    } else {
      try {
        window.ui.authActions.logout(['bearer']);
      } catch {}
    }
  }

  // review: Mejora UX en Swagger UI: fija Server response (1) -> Request URL (2) -> Curl (3) -> Responses (4) y compacta cajas JSON cortas
  function injectSwaggerUxStyles() {
    if (!document.getElementById('custom-swagger-ux-styles')) {
      const style = document.createElement('style');
      style.id = 'custom-swagger-ux-styles';
      style.textContent = [
        '.custom-live-wrapper { display: flex !important; flex-direction: column !important; }',
        '.custom-live-wrapper > .custom-order-server { order: 1 !important; }',
        '.custom-live-wrapper > .custom-order-url { order: 2 !important; }',
        '.custom-live-wrapper > .custom-order-curl { order: 3 !important; }',
        '.custom-live-wrapper > .custom-order-other { order: 4 !important; }',
        '.swagger-ui textarea.body-param__text, .swagger-ui .body-param textarea { min-height: 92px !important; }',
      ].join('\\n');
      document.head.appendChild(style);
    }

    document.querySelectorAll('table.live-responses-table').forEach((liveTable) => {
      let wrapper = liveTable.parentElement;
      while (wrapper && wrapper !== document.body) {
        const directHeadings = Array.from(wrapper.children)
          .map((c) =>
            c.tagName === 'H4'
              ? c.textContent?.trim()
              : c.querySelector('h4')?.textContent?.trim(),
          )
          .filter(Boolean);

        if (
          directHeadings.includes('Curl') &&
          directHeadings.includes('Server response')
        ) {
          break;
        }
        wrapper = wrapper.parentElement;
      }

      if (!wrapper || wrapper === document.body) return;
      wrapper.classList.add('custom-live-wrapper');

      Array.from(wrapper.children).forEach((child) => {
        const h4Text =
          child.tagName === 'H4'
            ? child.textContent?.trim() || ''
            : child.querySelector('h4')?.textContent?.trim() || '';

        switch (true) {
          case child === liveTable ||
            child.contains(liveTable) ||
            h4Text === 'Server response':
            child.classList.add('custom-order-server');
            break;
          case h4Text === 'Request URL' ||
            child.classList.contains('request-url') ||
            Boolean(child.querySelector('.request-url')):
            child.classList.add('custom-order-url');
            break;
          case h4Text === 'Curl' ||
            child.classList.contains('curl-command') ||
            Boolean(child.querySelector('.curl-command')):
            child.classList.add('custom-order-curl');
            break;
          default:
            child.classList.add('custom-order-other');
            break;
        }
      });
    });
  }

  // review: Reduce la altura de la caja negra Request body cuando el JSON tiene pocas líneas
  function compactShortRequestBodies() {
    document
      .querySelectorAll('textarea.body-param__text, .body-param textarea')
      .forEach((textarea) => {
        const updateHeight = () => {
          const lines = (textarea.value || '').split('\\n').length;
          const contentHeight = Math.max(88, lines * 20 + 24);

          if (contentHeight < 260) {
            textarea.style.setProperty('min-height', 'unset', 'important');
            textarea.style.setProperty('height', contentHeight + 'px', 'important');
          } else {
            textarea.style.setProperty('min-height', '260px', 'important');
            textarea.style.setProperty(
              'height',
              Math.min(420, contentHeight) + 'px',
              'important',
            );
          }
        };

        updateHeight();

        if (textarea.dataset.compactBound !== 'true') {
          textarea.addEventListener('input', updateHeight);
          textarea.dataset.compactBound = 'true';
        }
      });
  }

  

  // review: Renderiza una vista previa en tabla HTML cuando la respuesta es un CSV (ej. productividad-personal.csv) conservando el botón Download file
  function renderCsvPreviewInSwagger() {
    document
      .querySelectorAll('table.live-responses-table .response-col_description')
      .forEach((cell) => {
        if (cell.dataset.csvRendered === 'true') return;
        const downloadLink = Array.from(cell.querySelectorAll('a')).find(
          (a) =>
            a.textContent?.trim() === 'Download file' ||
            a.href?.startsWith('blob:'),
        );
        if (!downloadLink) return;

        fetch(downloadLink.href)
          .then((res) => res.text())
          .then((csvText) => {
            const lines = csvText
              .replace(/^\\uFEFF/, '')
              .split(/\\r?\\n/)
              .filter((line) => line.trim() !== '');
            if (lines.length < 2 || !lines[0].includes(';')) return;

            const wrapper = document.createElement('div');
            wrapper.style.cssText =
              'margin:10px 0;overflow-x:auto;border:1px solid #334155;border-radius:8px;background:#0f172a;padding:10px;';

            const title = document.createElement('div');
            title.innerText =
              'Vista previa del reporte (' +
              (downloadLink.download || 'productividad-personal.csv') +
              ')';
            title.style.cssText =
              'color:#38bdf8;font-weight:700;font-size:12px;margin-bottom:8px;';
            wrapper.appendChild(title);

            const table = document.createElement('table');
            table.style.cssText =
              'width:100%;border-collapse:collapse;font-size:12px;color:#f8fafc;';

            lines.forEach((line, idx) => {
              const cells = line.split(';').map((c) => c.replace(/^"|"$/g, ''));
              const tr = document.createElement('tr');
              if (idx === 0) {
                tr.style.background = '#1e293b';
              } else if (cells.length === 2) {
                tr.style.color = '#94a3b8';
              }

              cells.forEach((val) => {
                const td = document.createElement(idx === 0 ? 'th' : 'td');
                td.innerText = val;
                td.style.cssText =
                  'padding:6px 8px;border:1px solid #334155;text-align:' +
                  (idx === 0 ? 'left' : isNaN(Number(val)) ? 'left' : 'right') +
                  ';white-space:nowrap;';
                tr.appendChild(td);
              });
              table.appendChild(tr);
            });

            wrapper.appendChild(table);
            cell.insertBefore(wrapper, cell.firstChild);
            cell.dataset.csvRendered = 'true';
          })
          .catch(() => {});
      });
  }




  // review: Filtra visualmente los endpoints según el rol activo [ADMIN], [ADMIN, AGENTE], [EMPLEADO], [AUTENTICADO]
  function filterSwaggerByRole(role) {
    const sections = document.querySelectorAll('.opblock-tag-section');

    sections.forEach((section) => {
      if (role === 'ADMIN') {
        section.style.display = '';
        section.querySelectorAll('.opblock').forEach((op) => {
          op.style.display = '';
        });
        return;
      }

      const opblocks = section.querySelectorAll('.opblock');
      let visibleOpsCount = 0;

      opblocks.forEach((op) => {
        const rawDesc = (
          op.querySelector('.opblock-summary-description')?.textContent || ''
        )
          .trim()
          .toUpperCase();
        const hasAuthLock = Boolean(op.querySelector('.authorization__btn'));

        let roleTag = '';
        if (rawDesc.startsWith('[') && rawDesc.indexOf(']') > 1) {
          roleTag = rawDesc.substring(1, rawDesc.indexOf(']')).trim();
        } else if (rawDesc.includes('SOLO ADMIN Y AGENTE')) {
          roleTag = 'ADMIN, AGENTE';
        } else if (rawDesc.includes('SOLO ADMIN')) {
          roleTag = 'ADMIN';
        }

        let hideOp = false;
        switch (roleTag) {
          case 'ADMIN':
            hideOp = role !== 'ADMIN';
            break;
          case 'ADMIN, AGENTE':
            hideOp = role !== 'ADMIN' && role !== 'AGENTE';
            break;
          case 'EMPLEADO':
            hideOp = role !== 'EMPLEADO';
            break;
          case 'ADMIN, AGENTE, EMPLEADO':
          case 'AUTENTICADO':
            hideOp = !role;
            break;
          case 'PÚBLICO':
            hideOp = false;
            break;
          default:
            hideOp = !role && hasAuthLock;
            break;
        }

        op.style.display = hideOp ? 'none' : '';
        if (!hideOp) visibleOpsCount++;
      });

      if (opblocks.length > 0) {
        section.style.display = visibleOpsCount > 0 ? '' : 'none';
      } else {
        section.style.display = '';
      }
    });
  }

  // Intercepta fetch para capturar access_token en /auth/login e inyectar el Bearer activo
  const originalFetch = window.fetch.bind(window);
  window.fetch = async function (input, init = {}) {
    const url = typeof input === 'string' ? input : input?.url || '';
    const active = getActiveSession();

    if (active && active.token && !url.includes('/auth/login') && !url.includes('/auth/register')) {
      const headers = new Headers(init.headers || {});
      if (!headers.has('Authorization')) {
        headers.set('Authorization', 'Bearer ' + active.token);
      }
      init = { ...init, headers };
    }

    const response = await originalFetch(input, init);

    if (url.includes('/auth/login') && response.ok) {
      try {
        const cloned = response.clone();
        const data = await cloned.json();
        if (data && data.access_token && data.user) {
          const vault = getSessionsVault();
          vault[data.user.id] = {
            userId: data.user.id,
            email: data.user.ecorreo,
            name: data.user.name,
            role: data.user.role,
            token: data.access_token,
          };
          saveSessionsVault(vault);
          setCurrentUserId(data.user.id);
          applySwaggerAuth(data.access_token);
        }
      } catch {}
    }

    if (url.includes('/tasks') && response.ok) {
      try {
        const cloned = response.clone();
        const data = await cloned.json();
        const ticket = data?.ticket || (data?.id && data?.code ? data : null);
        const userId = getCurrentUserId();
        if (ticket && ticket.id && userId) {
          localStorage.setItem(
            TICKET_REF_KEY,
            JSON.stringify({ userId, id: ticket.id, code: ticket.code }),
          );
        }
      } catch {}
    }

    return response;
  };

  function mountSessionToolbar() {
    if (document.getElementById('helpdesk-session-bar')) return;
    const topbar = document.querySelector('.swagger-ui .topbar .topbar-wrapper');
    if (!topbar) return;

    const bar = document.createElement('div');
    bar.id = 'helpdesk-session-bar';
    bar.style.cssText =




    'display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;color:#fff;font-size:12px;';

    const statusBadge = document.createElement('span');
    statusBadge.id = 'helpdesk-session-badge';
    statusBadge.style.cssText =
      'padding:4px 10px;border-radius:999px;background:#1e293b;border:1px solid #334155;font-weight:600;';

    const quickSelect = document.createElement('select');
    quickSelect.id = 'helpdesk-quick-switch';
    quickSelect.style.cssText =
      'padding:4px 8px;border-radius:6px;background:#0f172a;color:#f8fafc;border:1px solid #475569;display:none;';
    quickSelect.addEventListener('change', (e) => {
      const selectedId = e.target.value;
      if (!selectedId) return;
      const vault = getSessionsVault();
      if (vault[selectedId]) {
        setCurrentUserId(selectedId);
        applySwaggerAuth(vault[selectedId].token);
      }
    });

    const refBadge = document.createElement('button');
    refBadge.id = 'helpdesk-ticket-ref';
    refBadge.type = 'button';
    refBadge.style.cssText =
      'display:none;padding:4px 10px;border-radius:6px;color:#e2e8f0;cursor:pointer;font-size:11px;';
    refBadge.title = 'Clic para copiar el UUID del último ticket creado';

    let copiedFeedback = false;
    refBadge.addEventListener('click', () => {
      const ref = JSON.parse(localStorage.getItem(TICKET_REF_KEY) || 'null');
      if (ref && ref.id) {
        navigator.clipboard?.writeText(ref.id);
        copiedFeedback = true;
        refBadge.innerText = 'UUID copiado: ' + ref.id;
        setTimeout(() => {
          copiedFeedback = false;
        }, 1500);
      }
    });

    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.innerText = 'Salir';
    logoutBtn.style.cssText =
      'padding:4px 10px;border-radius:6px;background:#dc2626;color:#fff;border:none;cursor:pointer;font-weight:600;';
    logoutBtn.addEventListener('click', () => {
      const currentId = getCurrentUserId();
      if (currentId) {
        const vault = getSessionsVault();
        delete vault[currentId];
        saveSessionsVault(vault);
      }
      setCurrentUserId('');
      applySwaggerAuth('');
    });

    bar.appendChild(statusBadge);
    bar.appendChild(quickSelect);
    bar.appendChild(refBadge);
    bar.appendChild(logoutBtn);
    topbar.appendChild(bar);

    const uiObserver = new MutationObserver(() => {
      injectSwaggerUxStyles();
      compactShortRequestBodies();
      renderCsvPreviewInSwagger();
    });
    uiObserver.observe(document.body, { childList: true, subtree: true });

    let lastVaultSignature = '';
    
    setInterval(() => {
      try {
        const now = Date.now();
        const currentUserId = getCurrentUserId();
        const vault = getSessionsVault();
        let vaultModified = false;

        // Limpia sesiones expiradas de la bóveda y calcula minutos/segundos restantes
        Object.keys(vault).forEach((uid) => {
          const entry = vault[uid];
          const payload = entry?.token ? decodeJwtPayload(entry.token) : null;
          if (!payload || (payload.exp && payload.exp * 1000 <= now)) {
            delete vault[uid];
            vaultModified = true;
          } else {
            entry._remainingSec = payload.exp
              ? Math.max(0, Math.floor((payload.exp * 1000 - now) / 1000))
              : null;
          }
        });

        if (vaultModified) {
          saveSessionsVault(vault);
        }

        const active = currentUserId ? vault[currentUserId] : null;
        if (!active && currentUserId) {
          setCurrentUserId('');
          applySwaggerAuth('');
        }

        if (active) {
          const sec = active._remainingSec;
          const timeLabel =
            typeof sec === 'number'
              ? ' · ' + Math.floor(sec / 60) + 'm ' + String(sec % 60).padStart(2, '0') + 's'
              : '';
          statusBadge.innerText = active.email + ' (' + active.role + ')' + timeLabel;
          statusBadge.style.background = '#065f46';
          statusBadge.style.border = '1px solid #10b981';
          logoutBtn.style.display = 'inline-block';
          filterSwaggerByRole(active.role);
        } else {
          statusBadge.innerText = 'Sin sesión (Invitado)';
          statusBadge.style.background = '#1e293b';
          statusBadge.style.border = '1px solid #334155';
          logoutBtn.style.display = 'none';
          filterSwaggerByRole(null);
        }

        // Actualiza el desplegable de sesiones activas (actualizando minutos cada 10s o al cambiar cuentas)
        const vaultUsers = Object.values(vault);
        const minuteBucket = Math.floor(now / 10000);
        const newSignature =
          vaultUsers
            .map((u) => u.userId + ':' + u.role + ':' + Math.floor((u._remainingSec || 0) / 60))
            .join(',') +
          '|' +
          (currentUserId || '') +
          '|' +
          minuteBucket;

        if (newSignature !== lastVaultSignature) {
          lastVaultSignature = newSignature;
          if (vaultUsers.length > 0) {
            quickSelect.style.display = 'inline-block';
            quickSelect.innerHTML = '';

            const headerOpt = document.createElement('option');
            headerOpt.value = '';
            headerOpt.text = 'Sesiones activas (' + vaultUsers.length + ')';
            headerOpt.selected = true;
            quickSelect.appendChild(headerOpt);

            vaultUsers.forEach((u) => {
              const opt = document.createElement('option');
              opt.value = u.userId;
              const mins =
                typeof u._remainingSec === 'number'
                  ? ' · ' + Math.ceil(u._remainingSec / 60) + 'm'
                  : '';
              const mark = u.userId === currentUserId ? '✓ ' : '';
              opt.text = mark + u.email + ' (' + u.role + mins + ')';
              quickSelect.appendChild(opt);
            });
          } else {
            quickSelect.style.display = 'none';
          }
        }

        if (!copiedFeedback) {
          const ref = JSON.parse(localStorage.getItem(TICKET_REF_KEY) || 'null');
          if (currentUserId && ref && ref.id && ref.userId === currentUserId) {
            refBadge.style.display = 'inline-block';
            refBadge.style.background = '#334155';
            refBadge.style.border = '1px solid #475569';
            const label = ref.code ? ref.code + ' · ' : '';
            refBadge.innerText = 'Ticket activo: ' + label + ref.id;
          } else {
            refBadge.style.display = 'none';
          }
        }

        injectSwaggerUxStyles();
        compactShortRequestBodies();

        renderCsvPreviewInSwagger();
        

      } catch {}
    }, 600);
  }

  window.addEventListener('load', () => {
    setTimeout(() => {      

      mountSessionToolbar();
      injectSwaggerUxStyles();
      compactShortRequestBodies();
      renderCsvPreviewInSwagger();

      const active = getActiveSession();

      if (active && active.token) {
        applySwaggerAuth(active.token);
      }
    }, 300);
  });
})();
`;
