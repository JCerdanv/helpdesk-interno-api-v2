// src/config/swagger-custom.ts
// review: Script inyectado en Swagger UI para auto-captura de JWT, resolución de perfil/rol desde /auth/profile, selector rápido de cuentas y copia rápida de UUID

export const swaggerCustomJsStr = `
  window.addEventListener('load', function() {
    const VAULT_KEY = 'helpdesk_swagger_sessions_vault';

    // review: Lee las sesiones vigentes almacenadas en localStorage y purga las expiradas
    function getSessionsVault() {
      try {
        const vault = JSON.parse(localStorage.getItem(VAULT_KEY) || '{}');
        const nowSec = Math.floor(Date.now() / 1000);
        let changed = false;
        Object.keys(vault).forEach((uid) => {
          if (vault[uid]?.exp && vault[uid].exp <= nowSec) {
            delete vault[uid];
            changed = true;
          }
        });
        if (changed) localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
        return vault;
      } catch (e) {
        return {};
      }
    }

    // review: Guarda el JWT en la bóveda local indexado por userId (sub) y enriquece con perfil si el JWT solo trae sub
    async function saveSessionToVault(token, origFetchFn) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (!payload?.sub) return;
        const vault = getSessionsVault();
        const existing = vault[payload.sub] || {};

        let email = payload.email || payload.ecorreo || existing.email || '';
        let role = payload.role || existing.role || '';

        if ((!email || !role) && origFetchFn) {
          try {
            const profileRes = await origFetchFn('/api/auth/profile', {
              headers: { Authorization: 'Bearer ' + token }
            });
            if (profileRes.ok) {
              const pJson = await profileRes.json();
              const pData = pJson?.data || pJson;
              email = pData?.ecorreo || pData?.email || email;
              role = pData?.role || role;
            }
          } catch (e) {}
        }

        vault[payload.sub] = {
          userId: payload.sub,
          email: email || 'Usuario',
          role: role || '',
          exp: payload.exp || null,
          token: token,
        };
        localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
      } catch (e) {}
    }

    // review: Cambia la sesión activa en Swagger UI sin perder las demás sesiones guardadas
    function switchActiveSession(token) {
      localStorage.removeItem('helpdesk_active_ticket');
      if (!token) {
        localStorage.removeItem('authorized');
        if (window.ui) {
          window.ui.authActions.logout(['bearer']);
        }
        return;
      }
      if (window.ui) window.ui.preauthorizeApiKey('bearer', token);
      localStorage.setItem('authorized', JSON.stringify({
        bearer: { name: 'bearer', schema: { type: 'http', scheme: 'bearer' }, value: token }
      }));
    }

    function getCurrentUserId() {
      try {
        const authData = JSON.parse(localStorage.getItem('authorized') || 'null');
        const token = authData?.bearer?.value;
        if (!token) return null;
        const payload = JSON.parse(atob(token.split('.')[1]));
        return payload?.sub || null;
      } catch (e) {
        return null;
      }
    }

    // review: Intercepta respuestas HTTP en Swagger para capturar login JWT y UUID de tickets recién creados
    const origFetch = window.fetch;
    try {
      const authData = JSON.parse(localStorage.getItem('authorized') || 'null');
      const initialToken = authData?.bearer?.value;
      if (initialToken) saveSessionToVault(initialToken, origFetch);
    } catch (e) {}

    window.fetch = async function(...args) {
      const response = await origFetch.apply(this, args);
      try {
        const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
        const method = (args[1]?.method || 'GET').toUpperCase();
        if (response.status === 200 || response.status === 201) {
          const clone = response.clone();
          const json = await clone.json();
          const data = json?.data || json;
          const activeUserId = getCurrentUserId();

          if (url.includes('/auth/login')) {
            const token = data?.access_token || data?.accessToken;
            if (token) {
              await saveSessionToVault(token, origFetch);
              switchActiveSession(token);
            }
          } else if (url.includes('/tasks') && method === 'POST' && activeUserId && data?.id) {
            localStorage.setItem('helpdesk_active_ticket', JSON.stringify({
              userId: activeUserId,
              code: data.code || '',
              id: data.id
            }));
          }
        }
      } catch (e) {}
      return response;
    };

    // review: Barra superior flotante con selector de cuentas, estado de sesión y botón Salir
    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;top:12px;right:20px;z-index:9999;display:flex;flex-direction:column;align-items:flex-end;gap:6px;font-family:sans-serif;';
    document.body.appendChild(container);

    const topRow = document.createElement('div');
    topRow.style.cssText = 'display:flex;align-items:center;gap:6px;';
    container.appendChild(topRow);

    const quickSelect = document.createElement('select');
    quickSelect.id = 'quick-session-switcher';
    quickSelect.title = 'Cambiar rápidamente entre ADMIN, AGENTE y EMPLEADO';
    quickSelect.style.cssText = 'display:none;padding:5px 8px;border-radius:16px;font-size:11px;font-weight:bold;background:#0f172a;color:#f8fafc;border:1px solid #334155;cursor:pointer;outline:none;';
    quickSelect.addEventListener('change', (e) => {
      const selectedUserId = e.target.value;
      if (!selectedUserId) return;
      const vault = getSessionsVault();
      if (vault[selectedUserId]?.token) {
        switchActiveSession(vault[selectedUserId].token);
      }
    });
    topRow.appendChild(quickSelect);

    const badge = document.createElement('div');
    badge.id = 'jwt-session-badge';
    badge.style.cssText = 'padding:6px 14px;border-radius:20px;font-size:12px;font-weight:bold;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;box-shadow:0 2px 8px rgba(0,0,0,0.25);transition:all 0.3s ease;';
    badge.innerText = '🔒 Sin sesión activa';
    topRow.appendChild(badge);

    const logoutBtn = document.createElement('button');
    logoutBtn.innerText = 'Salir';
    logoutBtn.title = 'Cerrar sesión actual';
    logoutBtn.style.cssText = 'display:none;padding:5px 10px;border-radius:16px;font-size:11px;font-weight:bold;background:#dc2626;color:#ffffff;border:1px solid #991b1b;cursor:pointer;';
    logoutBtn.addEventListener('click', () => switchActiveSession(null));
    topRow.appendChild(logoutBtn);

    const refBadge = document.createElement('div');
    refBadge.id = 'active-ticket-badge';
    refBadge.style.cssText = 'display:none;padding:5px 12px;border-radius:20px;font-size:11px;font-weight:bold;background:#1e293b;color:#f8fafc;border:1px solid #475569;box-shadow:0 2px 8px rgba(0,0,0,0.25);cursor:pointer;user-select:all;transition:all 0.2s ease;';
    refBadge.title = 'Haz clic para copiar el UUID del ticket';
    container.appendChild(refBadge);

    let copiedFeedback = false;
    refBadge.addEventListener('click', () => {
      try {
        const ref = JSON.parse(localStorage.getItem('helpdesk_active_ticket') || 'null');
        if (ref?.id && ref.userId === getCurrentUserId()) {
          navigator.clipboard.writeText(ref.id);
          copiedFeedback = true;
          refBadge.style.background = '#0284c7';
          refBadge.innerText = '✅ ¡UUID de ticket copiado!';
          setTimeout(() => { copiedFeedback = false; }, 1500);
        }
      } catch (e) {}
    });

    // review: Filtra visualmente los endpoints en Swagger según las etiquetas [ADMIN], [ADMIN, AGENTE], [EMPLEADO], [PÚBLICO]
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
          const rawDesc = (op.querySelector('.opblock-summary-description')?.textContent || '').trim().toUpperCase();
          const isLocked = Boolean(op.querySelector('.authorization__btn.locked'));

          let roleTag = '';
          if (rawDesc.startsWith('[') && rawDesc.indexOf(']') > 1) {
            roleTag = rawDesc.substring(1, rawDesc.indexOf(']')).trim();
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
              hideOp = !role && isLocked;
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


    // review: Mejora UX en Swagger UI: reordena visualmente con CSS Flex para que "Server response" aparezca antes de "Curl"
    function reorderSwaggerResponseBlocks() {
      document.querySelectorAll('table.live-responses-table').forEach((liveTable) => {
        if (liveTable.dataset.reordered === 'true') return;

        let wrapper = liveTable.parentElement;
        while (wrapper && wrapper !== document.body) {
          const headings = Array.from(wrapper.querySelectorAll('h4')).map((h) =>
            h.textContent?.trim(),
          );
          if (headings.includes('Curl') && headings.includes('Server response')) {
            break;
          }
          wrapper = wrapper.parentElement;
        }

        if (!wrapper || wrapper === document.body) return;

        wrapper.style.display = 'flex';
        wrapper.style.flexDirection = 'column';

        Array.from(wrapper.children).forEach((child) => {
          const text = child.textContent || '';

          switch (true) {
            case child.contains(liveTable) ||
              text.includes('Server response') ||
              text.includes('Response body'):
              child.style.order = '1';
              break;
            case text.includes('Request URL') ||
              Boolean(child.querySelector('.request-url')):
              child.style.order = '2';
              break;
            case text.includes('Curl') ||
              Boolean(child.querySelector('.curl-command')):
              child.style.order = '3';
              break;
            default:
              child.style.order = '4';
              break;
          }
        });

        liveTable.dataset.reordered = 'true';
      });
    }


    let isExpiring = false;
    let lastVaultSignature = '';
    let resolvingSub = '';

    setInterval(() => {
      try {
        const currentUserId = getCurrentUserId();
        const vault = getSessionsVault();
        const vaultUsers = Object.values(vault);

        const newSignature =
          vaultUsers.map((u) => u.userId + ':' + u.role + ':' + u.email).join(',') +
          '|' +
          (currentUserId || '');
        if (newSignature !== lastVaultSignature) {
          lastVaultSignature = newSignature;
          if (vaultUsers.length > 0) {
            quickSelect.style.display = 'block';
            quickSelect.innerHTML = '';
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.text = '🔄 Cambiar cuenta...';
            quickSelect.appendChild(placeholder);
            vaultUsers.forEach((u) => {
              const opt = document.createElement('option');
              opt.value = u.userId;
              opt.text = u.email + ' (' + u.role + ')';
              if (u.userId === currentUserId) opt.selected = true;
              quickSelect.appendChild(opt);
            });
          } else {
            quickSelect.style.display = 'none';
          }
        }

        if (!copiedFeedback) {
          const ref = JSON.parse(localStorage.getItem('helpdesk_active_ticket') || 'null');
          if (currentUserId && ref?.id && ref.userId === currentUserId) {
            refBadge.style.display = 'block';
            refBadge.style.background = '#334155';
            refBadge.style.border = '1px solid #475569';
            const label = ref.code ? ref.code + ' • ' : '';
            refBadge.innerText = '🎫 Ticket activo: ' + label + ref.id + ' 📋';
          } else {
            refBadge.style.display = 'none';
          }
        }

        reorderSwaggerResponseBlocks();

        if (isExpiring) return;

        const authData = localStorage.getItem('authorized');
        if (authData) {
          const parsed = JSON.parse(authData);
          const token = parsed?.bearer?.value;
          if (token) {
            const payload = JSON.parse(atob(token.split('.')[1]));
            const nowSec = Math.floor(Date.now() / 1000);
            const remaining = payload.exp ? payload.exp - nowSec : null;

            if (remaining !== null && remaining <= 0) {
              isExpiring = true;
              setTimeout(() => {
                switchActiveSession(null);
                filterSwaggerByRole(null);
                badge.style.background = '#b91c1c';
                badge.style.color = '#ffffff';
                badge.style.border = '1px solid #991b1b';
                badge.innerText = '⛔ Sesión expirada - Cerrando...';
                setTimeout(() => window.location.reload(), 1200);
              }, 2000);
              return;
            }

            const sessionInfo = (payload.sub && vault[payload.sub]) || {};
            const effectiveRole = payload.role || sessionInfo.role || null;
            const userEmail = payload.email || payload.ecorreo || sessionInfo.email || 'Autenticado';

            if (!effectiveRole && payload.sub && resolvingSub !== payload.sub) {
              resolvingSub = payload.sub;
              saveSessionToVault(token, origFetch).finally(() => {
                resolvingSub = '';
              });
            }

            logoutBtn.style.display = 'block';
            filterSwaggerByRole(effectiveRole);

            if (remaining !== null && remaining <= 180) {
              const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
              const secs = String(remaining % 60).padStart(2, '0');
              badge.style.background = '#d97706';
              badge.style.color = '#ffffff';
              badge.style.border = '1px solid #b45309';
              badge.innerText = '⏳ ' + userEmail + ' (' + (effectiveRole || '') + ') • Expira en ' + mins + ':' + secs;
              return;
            }

            badge.style.background = '#15803d';
            badge.style.color = '#ffffff';
            badge.style.border = '1px solid #166534';
            badge.innerText = '🟢 ' + userEmail + ' (' + (effectiveRole || '') + ')';
            return;
          }
        }

        logoutBtn.style.display = 'none';
        filterSwaggerByRole(null);
        badge.style.background = '#ffffff';
        badge.style.color = '#0f172a';
        badge.style.border = '1px solid #cbd5e1';
        badge.innerText = '🔒 Sin sesión activa';
      } catch (e) {}
    }, 1000);
  });
`;
