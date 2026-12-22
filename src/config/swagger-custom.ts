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





  // v2.2 · Ordena visualización en vivo (Body -> URL -> Headers & Duration -> Curl -> Responses) y restaura modo nativo si swaggerUxEnabled === false
  function injectSwaggerUxStyles() {
    const existingStyle = document.getElementById('custom-swagger-ux-styles');

    switch (swaggerUxEnabled) {
      case false: {
        // v2.2 · Modo nativo: elimina estilos personalizados y devuelve Response headers / Request duration a su celda original
        if (existingStyle) existingStyle.remove();

        document.querySelectorAll('.custom-live-wrapper').forEach((wrapper) => {
          const descCell = wrapper.querySelector(
            'table.live-responses-table td.response-col_description',
          );
          const metaBox = wrapper.querySelector('.custom-extracted-meta');

          if (descCell && metaBox) {
            Array.from(metaBox.children).forEach((node) => {
              descCell.appendChild(node);
            });
            metaBox.remove();
          }

          wrapper.classList.remove('custom-live-wrapper');
          Array.from(wrapper.children).forEach((child) => {
            child.classList.remove(
              'custom-order-server',
              'custom-order-url',
              'custom-order-headers',
              'custom-order-curl',
              'custom-order-other',
            );
          });
        });

        document
          .querySelectorAll('textarea.body-param__text, .body-param textarea')
          .forEach((textarea) => {
            textarea.style.removeProperty('min-height');
            textarea.style.removeProperty('height');
          });
        return;
      }

      default:
        break;
    }

    if (!existingStyle) {
      const style = document.createElement('style');
      style.id = 'custom-swagger-ux-styles';
      style.textContent = [
        '.swagger-ui .topbar { position: sticky !important; top: 0 !important; z-index: 1000 !important; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35) !important; }',
        // v2.2 · Oculta el buscador nativo de Swagger solo mientras las mejoras UX están activas
        '.swagger-ui .filter-container { display: none !important; }',
        '.custom-live-wrapper { display: flex !important; flex-direction: column !important; }',
        '.custom-live-wrapper > .custom-order-server { order: 1 !important; }',
        '.custom-live-wrapper > .custom-order-url { order: 2 !important; }',
        '.custom-live-wrapper > .custom-order-headers { order: 3 !important; }',
        '.custom-live-wrapper > .custom-order-curl { order: 4 !important; }',
        '.custom-live-wrapper > .custom-order-other { order: 5 !important; }',
        '.swagger-ui textarea.body-param__text, .swagger-ui .body-param textarea { min-height: 92px !important; }',
      ].join('\\n');
      document.head.appendChild(style);
    }

    document.querySelectorAll('table.live-responses-table').forEach((liveTable) => {
      // v2.2 · Busca el ancestro inmediato que contiene Curl, Request URL y Server response
      let wrapper = liveTable.parentElement;
      while (wrapper && wrapper !== document.body) {
        if (
          wrapper.querySelector('.curl-command') &&
          wrapper.querySelector('.request-url')
        ) {
          break;
        }
        wrapper = wrapper.parentElement;
      }

      if (!wrapper || wrapper === document.body) return;
      wrapper.classList.add('custom-live-wrapper');

      // v2.2 · Extrae cada <h5> (Response headers / Request duration) junto con su bloque <pre> hermano tras Request URL
      const descCell = liveTable.querySelector('td.response-col_description');
      if (descCell && !wrapper.querySelector('.custom-extracted-meta')) {
        const metaBox = document.createElement('div');
        metaBox.className = 'custom-extracted-meta custom-order-headers';

        descCell.querySelectorAll('h5').forEach((h5) => {
          const title = (h5.textContent || '').trim().toLowerCase();
          switch (title) {
            case 'response headers':
            case 'request duration': {
              const siblingContent = h5.nextElementSibling;
              metaBox.appendChild(h5);
              if (siblingContent && siblingContent.tagName !== 'H5') {
                metaBox.appendChild(siblingContent);
              }
              break;
            }
            default:
              break;
          }
        });

        if (metaBox.children.length > 0) {
          wrapper.appendChild(metaBox);
        }
      }

      Array.from(wrapper.children).forEach((child) => {
        if (child.classList.contains('custom-order-headers')) return;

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
    // v2.2 · Respeta el modo nativo si el ADMIN desactivó las mejoras UX
    if (!swaggerUxEnabled) return;

    document
      .querySelectorAll('textarea.body-param__text, .body-param textarea')
      .forEach((textarea) => {
        const updateHeight = () => {
          if (!swaggerUxEnabled) return;
          const lines = (textarea.value || '').split('\\n').length;
          const contentHeight = Math.max(88, lines * 20 + 24);

          switch (contentHeight < 260) {
            case true:
              textarea.style.setProperty('min-height', 'unset', 'important');
              textarea.style.setProperty('height', contentHeight + 'px', 'important');
              break;
            default:
              textarea.style.setProperty('min-height', '260px', 'important');
              textarea.style.setProperty(
                'height',
                Math.min(420, contentHeight) + 'px',
                'important',
              );
              break;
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
    // v2.2 · Respeta el modo nativo si el ADMIN desactivó las mejoras UX
    if (!swaggerUxEnabled) return;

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
            if (!swaggerUxEnabled) return;
            const lines = csvText
              .replace(/^\\uFEFF/, '')
              .split(/\\r?\\n/)
              .filter((line) => line.trim() !== '');
            if (lines.length < 2 || !lines[0].includes(';')) return;

            const wrapper = document.createElement('div');
            wrapper.className = 'helpdesk-csv-preview';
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




  
  // v2.2 · Estado del filtro de texto para el buscador instantáneo de endpoints (Ctrl + K)
  let currentSearchQuery = '';

  // review: Filtra visualmente los endpoints según el rol activo y el texto de búsqueda (v2.2)
  function filterSwaggerByRole(role) {
    const sections = document.querySelectorAll('.opblock-tag-section');
    const query = currentSearchQuery.trim().toLowerCase();

    sections.forEach((section) => {
      switch (true) {
        case !swaggerUxEnabled:
          section.style.display = '';
          section.querySelectorAll('.opblock').forEach((op) => {
            op.style.display = '';
          });
          return;
        default:
          break;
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
        switch (true) {
          case rawDesc.startsWith('[') && rawDesc.indexOf(']') > 1:
            roleTag = rawDesc.substring(1, rawDesc.indexOf(']')).trim();
            break;
          case rawDesc.includes('SOLO ADMIN Y AGENTE'):
            roleTag = 'ADMIN, AGENTE';
            break;
          case rawDesc.includes('SOLO ADMIN'):
            roleTag = 'ADMIN';
            break;
          default:
            break;
        }

        let hideByRole = false;
        switch (roleTag) {
          case 'ADMIN':
            hideByRole = role !== 'ADMIN';
            break;
          case 'ADMIN, AGENTE':
            hideByRole = role !== 'ADMIN' && role !== 'AGENTE';
            break;
          case 'EMPLEADO':
            hideByRole = role !== 'EMPLEADO';
            break;
          case 'ADMIN, AGENTE, EMPLEADO':
          case 'AUTENTICADO':
            hideByRole = !role;
            break;
          case 'PÚBLICO':
            hideByRole = false;
            break;
          default:
            hideByRole = !role && hasAuthLock;
            break;
        }

        // v2.2 · Evaluación de coincidencia por texto (método, ruta o resumen)
        let hideBySearch = false;
        switch (query.length > 0) {
          case true: {
            const methodText = (
              op.querySelector('.opblock-summary-method')?.textContent || ''
            ).toLowerCase();
            const pathText = (
              op.querySelector('.opblock-summary-path')?.textContent || ''
            ).toLowerCase();
            const haystack = methodText + ' ' + pathText + ' ' + rawDesc.toLowerCase();
            hideBySearch = !haystack.includes(query);
            break;
          }
          default:
            hideBySearch = false;
            break;
        }

        const hideOp = hideByRole || hideBySearch;
        op.style.display = hideOp ? 'none' : '';
        if (!hideOp) visibleOpsCount++;
      });

      switch (opblocks.length > 0) {
        case true:
          section.style.display = visibleOpsCount > 0 ? '' : 'none';
          break;
        default:
          section.style.display = '';
          break;
      }
    });
  }



  // Intercepta fetch para capturar access_token en /auth/login e inyectar el Bearer activo
  // review: v2.1 · Política de inactividad por rol leída desde GET /api/auth/session-policy (fuente única en .env)
  let sessionPolicyCache = {
    ADMIN: 5,
    AGENTE: 15,
    EMPLEADO: 10,
  };
  let lastHumanActivityAt = Date.now();
  let refreshInFlight = null;



  // review: v2.1 · Interruptor maestro de mejoras UX controlado desde .env y endpoint PATCH /api/swagger-ux
  let swaggerUxEnabled = true;



  // Intercepta fetch para capturar access_token + refresh_token en /auth/login e inyectar el Bearer activo
  const originalFetch = window.fetch.bind(window);

  async function syncSwaggerUxFlag() {
    try {
      const res = await originalFetch('/api/swagger-ux');
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data?.enabled !== 'boolean') return;

      swaggerUxEnabled = data.enabled;
      const execPill = document.getElementById('helpdesk-exec-pill');
      const opsPill = document.getElementById('helpdesk-ops-pill');
      const idleBadge = document.getElementById('helpdesk-idle-badge');

      switch (swaggerUxEnabled) {
        case false:
          if (execPill) execPill.style.display = 'none';
          if (opsPill) opsPill.style.display = 'none';
          if (idleBadge) idleBadge.style.display = 'none';

          // v2.2 · Reversión completa al modo nativo: elimina selectores de agentes y vistas previas CSV
          document
            .querySelectorAll('.helpdesk-agent-picker, .helpdesk-csv-preview')
            .forEach((el) => el.remove());
          document
            .querySelectorAll('[data-csv-rendered="true"]')
            .forEach((cell) => delete cell.dataset.csvRendered);

          injectSwaggerUxStyles();
          filterSwaggerByRole('ADMIN');
          break;
        default: {
          const active = getActiveSession();
          injectSwaggerUxStyles();
          renderCsvPreviewInSwagger();
          enhanceAdminAssignSelector();
          filterSwaggerByRole(active ? active.role : null);
          break;
        }
      }

    } catch {}
  }






  ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach((evt) => {
    window.addEventListener(
      evt,
      () => {
        lastHumanActivityAt = Date.now();
      },
      { passive: true },
    );
  });

  function getMaxIdleMsForRole(role) {
    const mins = sessionPolicyCache[role] || 10;
    return mins * 60_000;
  }

  function isHumanRecentlyActive(role) {
    return Date.now() - lastHumanActivityAt < getMaxIdleMsForRole(role);
  }



  async function loadSessionPolicyFromApi() {
    try {
      const res = await originalFetch('/api/auth/session-policy');
      if (res.ok) {
        const data = await res.json();
        if (data && data.idleTimeoutByRoleMinutes) {
          sessionPolicyCache = {
            ...sessionPolicyCache,
            ...data.idleTimeoutByRoleMinutes,
          };
        }
      }
    } catch {}
  }

  // review: v2.1 · Renueva silenciosamente el access_token usando /api/auth/refresh si el usuario sigue activo
  async function trySilentTokenRefresh(active) {
    if (!active || !active.refreshToken || !isHumanRecentlyActive(active.role)) {
      return null;
    }
    if (refreshInFlight) return refreshInFlight;

    refreshInFlight = (async () => {
      try {
        const res = await originalFetch('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: active.refreshToken }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data && data.access_token && data.refresh_token && data.user) {
          const vault = getSessionsVault();
          vault[data.user.id] = {
            userId: data.user.id,
            email: data.user.ecorreo,
            name: data.user.name,
            role: data.user.role,
            token: data.access_token,
            refreshToken: data.refresh_token,
          };
          saveSessionsVault(vault);
          setCurrentUserId(data.user.id);
          applySwaggerAuth(data.access_token);
          return data.access_token;
        }
      } catch {}
      return null;
    })();

    try {
      return await refreshInFlight;
    } finally {
      refreshInFlight = null;
    }
  }

  window.fetch = async function (input, init = {}) {
    const url = typeof input === 'string' ? input : input?.url || '';
    const active = getActiveSession();
    const isAuthPublicRoute =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/session-policy');

    if (active && active.token && !isAuthPublicRoute) {
      const headers = new Headers(init.headers || {});
      if (!headers.has('Authorization')) {
        headers.set('Authorization', 'Bearer ' + active.token);
      }
      init = { ...init, headers };
    }

    let response = await originalFetch(input, init);

    // review: v2.1 · Si el access_token expiró (401) pero hubo actividad humana reciente, renovar y reintentar 1 vez
    if (response.status === 401 && active && active.refreshToken && !isAuthPublicRoute) {
      const renewedToken = await trySilentTokenRefresh(active);
      if (renewedToken) {
        const retryHeaders = new Headers(init.headers || {});
        retryHeaders.set('Authorization', 'Bearer ' + renewedToken);
        response = await originalFetch(input, { ...init, headers: retryHeaders });
      }
    }

    if (url.includes('/auth/login') && response.ok) {
      try {
        const cloned = response.clone();
        const data = await cloned.json();
        if (data && data.access_token && data.user) {
          lastHumanActivityAt = Date.now();
          if (typeof data.idleTimeoutMinutes === 'number') {
            sessionPolicyCache[data.user.role] = data.idleTimeoutMinutes;
          }
          const vault = getSessionsVault();
          vault[data.user.id] = {
            userId: data.user.id,
            email: data.user.ecorreo,
            name: data.user.name,
            role: data.user.role,
            token: data.access_token,
            refreshToken: data.refresh_token || null,
          };
          saveSessionsVault(vault);
          setCurrentUserId(data.user.id);
          applySwaggerAuth(data.access_token);
          // v2.2 · Colapsa el formulario de login tras autenticarse correctamente
          if (swaggerUxEnabled) {
            setTimeout(collapseLoginEndpoints, 150);
          }
        }   // (cierra if (data && data.access_token && data.user))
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

    // review: v2.1 · Sincroniza al instante si el ADMIN activa o desactiva PATCH /api/swagger-ux
    if (url.includes('/swagger-ux') && response.ok) {
      void syncSwaggerUxFlag();
    }

    return response;
  };


  // v2.2 · Minimiza (colapsa) todos los endpoints abiertos en Swagger al cerrar sesión o expirar por inactividad
  function collapseAllOpenEndpoints() {
    document
      .querySelectorAll('.opblock.is-open .opblock-summary')
      .forEach((summary) => summary.click());
  }


    // v2.2 · Colapsa automáticamente los endpoints de /auth/login tras iniciar sesión con éxito
  function collapseLoginEndpoints() {
    document.querySelectorAll('.opblock.is-open').forEach((op) => {
      const pathText = (
        op.querySelector('.opblock-summary-path')?.textContent || ''
      ).trim();
      if (pathText.endsWith('/auth/login')) {
        op.querySelector('.opblock-summary')?.click();
      }
    });
  }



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


    // review: v2.1 · Cierra la sesión local y revoca el refreshToken en PostgreSQL
    logoutBtn.addEventListener('click', () => {
      const currentId = getCurrentUserId();
      if (currentId) {
        const vault = getSessionsVault();
        const sessionToClose = vault[currentId];
        if (sessionToClose?.refreshToken) {
          originalFetch('/api/auth/logout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken: sessionToClose.refreshToken }),
          }).catch(() => {});
        }
        delete vault[currentId];
        saveSessionsVault(vault);
      }
      setCurrentUserId('');
      applySwaggerAuth('');
      // v2.2 · Colapsa todos los endpoints abiertos al salir manualmente
      collapseAllOpenEndpoints();
    });



    bar.appendChild(statusBadge);
    bar.appendChild(quickSelect);
    bar.appendChild(refBadge);
    bar.appendChild(logoutBtn);
    topbar.appendChild(bar);

  // review: v2.0 · Rellena automáticamente el JSON de PATCH /api/users/me con los datos actuales del usuario activo
  function prefillUpdateMyProfileBody() {
    const active = getActiveSession();
    if (!active || !active.token) return;

    document.querySelectorAll('.opblock.is-open').forEach((op) => {
      const pathText = (
        op.querySelector('.opblock-summary-path')?.textContent || ''
      ).trim();
      const methodText = (
        op.querySelector('.opblock-summary-method')?.textContent || ''
      )
        .trim()
        .toUpperCase();

      if (methodText !== 'PATCH' || !pathText.endsWith('/users/me')) return;

      const textarea = op.querySelector(
        'textarea.body-param__text, .body-param textarea',
      );
      if (!textarea) return;

      const signature = active.userId + ':' + active.token.slice(-12);
      if (textarea.dataset.prefilledFor === signature) return;
      textarea.dataset.prefilledFor = signature;

      originalFetch('/api/auth/profile', {
        headers: { Authorization: 'Bearer ' + active.token },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((profile) => {
          if (!profile) return;
          const payload = {
            name: profile.name || active.name || '',
            ecorreo: profile.ecorreo || active.email || '',
            phone: profile.phone || '',
          };

          const setter = Object.getOwnPropertyDescriptor(
            window.HTMLTextAreaElement.prototype,
            'value',
          )?.set;
          const formatted = JSON.stringify(payload, null, 2);

          if (setter) {
            setter.call(textarea, formatted);
          } else {
            textarea.value = formatted;
          }
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
          textarea.dispatchEvent(new Event('change', { bubbles: true }));
        })
        .catch(() => {});
    });
  }



    // review: Observador DOM que aplica mejoras UX, compacta cajas JSON, autocompleta /users/me y renderiza CSV
    const uiObserver = new MutationObserver(() => {
      // v2.2 · Asegura que la barra de búsqueda Ctrl + K se monte aunque Swagger renderice tarde
      mountQuickEndpointSearchBar();
      injectSwaggerUxStyles();
      compactShortRequestBodies();
      prefillUpdateMyProfileBody();
      enhanceAdminAssignSelector();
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

      // review: v2.1 · Limpia sesiones expiradas de la bóveda o renueva silenciosamente si hay actividad reciente
      Object.keys(vault).forEach((uid) => {
        const entry = vault[uid];
        const payload = entry?.token ? decodeJwtPayload(entry.token) : null;
        if (!payload || (payload.exp && payload.exp * 1000 <= now)) {
          if (entry?.refreshToken && isHumanRecentlyActive(entry.role)) {
            void trySilentTokenRefresh(entry);
          } else {
            delete vault[uid];
            vaultModified = true;
          }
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



  // review: v2.0 · Pastilla ejecutiva flotante (solo ADMIN) que consulta /api/users/online cada 60 segundos
  function mountExecutivePresencePill() {
    if (document.getElementById('helpdesk-exec-pill')) return;

    const pill = document.createElement('div');
    pill.id = 'helpdesk-exec-pill';
    pill.style.cssText = [
      'position:fixed',
      'bottom:18px',
      'right:18px',
      'z-index:9999',
      'display:none',
      'max-width:360px',
      'background:#0f172a',
      'color:#f8fafc',
      'border:1px solid #334155',
      'border-left:4px solid #10b981',
      'border-radius:12px',
      'padding:10px 14px',
      'box-shadow:0 10px 25px rgba(0,0,0,0.45)',
      'font-family:system-ui,-apple-system,sans-serif',
      'font-size:12px',
      'line-height:1.4',
      // 'cursor:pointer',
      'cursor:grab'
    ].join(';');

    const header = document.createElement('div');
    header.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:700;color:#38bdf8;';

    const summaryText = document.createElement('div');
    summaryText.style.cssText = 'margin-top:4px;color:#e2e8f0;';

    const deltaText = document.createElement('div');
    deltaText.style.cssText =
      'margin-top:4px;font-size:11px;color:#fbbf24;font-weight:600;';

    pill.appendChild(header);
    pill.appendChild(summaryText);
    pill.appendChild(deltaText);
    document.body.appendChild(pill);

    // review: v2.0 · Activa el arrastre libre para la pastilla ejecutiva del ADMIN y guarda su posición
    makeElementDraggable(pill, 'helpdesk_exec_pill_pos');    

    let previousOnlineMap = null;

    async function refreshOnlinePresence() {
      const active = getActiveSession();
      switch (true) {
        case !swaggerUxEnabled || !active || active.role !== 'ADMIN':
          pill.style.display = 'none';
          previousOnlineMap = null;
          return;
        default:
          break;
      }

      try {
        const res = await originalFetch('/api/users/online?minutes=5', {
          headers: { Authorization: 'Bearer ' + active.token },
        });
        if (!res.ok) return;
        const data = await res.json();

        pill.style.display = 'block';
        const timeStr = new Date().toLocaleTimeString('es-PE', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        header.innerHTML =
          '<span>🟢 Personal en línea: ' +
          data.totalOnline +
          '</span><span style="color:#94a3b8;font-weight:400;">' +
          timeStr +
          '</span>';



        // review: v2.0 · Renderiza cada usuario en línea como chip clicable (exceptuando al propio ADMIN)
        summaryText.innerHTML = '';
        const onlineUsers = Array.isArray(data.users) ? data.users : [];

        if (onlineUsers.length === 0) {
          summaryText.innerText = 'Sin actividad reciente';
        } else {
          const chipsWrap = document.createElement('div');
          chipsWrap.style.cssText =
            'display:flex;flex-wrap:wrap;gap:5px;margin-top:4px;';

          onlineUsers.forEach((u) => {
            const isSelfAdmin = u.id === active.userId;
            const chip = document.createElement('button');
            chip.type = 'button';

            if (isSelfAdmin) {
              chip.title = 'Tu sesión actual de Administrador (no seleccionable)';
              chip.innerText = '👤 ' + u.name + ' (Tú · ' + u.role + ')';
              chip.style.cssText = [
                'background:#0f172a',
                'color:#94a3b8',
                'border:1px dashed #334155',
                'border-radius:6px',
                'padding:3px 7px',
                'font-size:11px',
                'font-weight:500',
                'cursor:default',
              ].join(';');
              chip.addEventListener('click', (ev) => ev.stopPropagation());
              chipsWrap.appendChild(chip);
              return;
            }

            chip.title = 'Clic para copiar UUID (' + u.id + ') y rellenar formularios abiertos';
            chip.innerText = '📋 ' + u.name + ' (' + u.role + ')';
            chip.style.cssText = [
              'background:#1e293b',
              'color:#f8fafc',
              'border:1px solid #475569',
              'border-radius:6px',
              'padding:3px 7px',
              'font-size:11px',
              'font-weight:600',
              'cursor:pointer',
            ].join(';');

            chip.addEventListener('click', (ev) => {
              ev.stopPropagation();

              // 1. Copia el UUID al portapapeles
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(u.id).catch(() => {});
              }

              // 2. Rellena cajas JSON abiertas con "userId" (notifications/send) o "assigneeId" (tasks/assign)
              document
                .querySelectorAll('.opblock.is-open textarea.body-param__text, .opblock.is-open .body-param textarea')
                .forEach((textarea) => {
                  try {
                    const parsed = JSON.parse(textarea.value);
                    let changed = false;
                    if (Object.prototype.hasOwnProperty.call(parsed, 'userId')) {
                      parsed.userId = u.id;
                      changed = true;
                    }
                    if (Object.prototype.hasOwnProperty.call(parsed, 'assigneeId')) {
                      parsed.assigneeId = u.id;
                      changed = true;
                    }
                    if (changed) {
                      const setter = Object.getOwnPropertyDescriptor(
                        window.HTMLTextAreaElement.prototype,
                        'value',
                      )?.set;
                      const formatted = JSON.stringify(parsed, null, 2);
                      if (setter) setter.call(textarea, formatted);
                      else textarea.value = formatted;
                      textarea.dispatchEvent(new Event('input', { bubbles: true }));
                      textarea.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                  } catch {}
                });

              // 3. Rellena inputs de filtro "assigneeId" si GET /api/tasks está abierto
              document
                .querySelectorAll('.opblock.is-open input[type="text"]')
                .forEach((inp) => {
                  const ph = (inp.placeholder || '').toLowerCase();
                  if (ph === 'assigneeid') {
                    const setter = Object.getOwnPropertyDescriptor(
                      window.HTMLInputElement.prototype,
                      'value',
                    )?.set;
                    if (setter) setter.call(inp, u.id);
                    else inp.value = u.id;
                    inp.dispatchEvent(new Event('input', { bubbles: true }));
                    inp.dispatchEvent(new Event('change', { bubbles: true }));
                  }
                });

              const prevLabel = chip.innerText;
              chip.innerText = '✅ UUID copiado (' + u.name + ')';
              chip.style.borderColor = '#10b981';
              setTimeout(() => {
                chip.innerText = prevLabel;
                chip.style.borderColor = '#475569';
              }, 1600);
            });

            chipsWrap.appendChild(chip);
          });

          summaryText.appendChild(chipsWrap);
        }




        const currentMap = new Map(
          (data.users || []).map((u) => [u.id, u.name + ' (' + u.role + ')']),
        );

        if (previousOnlineMap !== null) {
          const joined = [];
          const left = [];
          currentMap.forEach((label, id) => {
            if (!previousOnlineMap.has(id)) joined.push('+ ' + label);
          });
          previousOnlineMap.forEach((label, id) => {
            if (!currentMap.has(id)) left.push('- ' + label);
          });

          const changes = [...joined, ...left];
          if (changes.length > 0) {
            pill.style.borderLeftColor = '#f59e0b';
            deltaText.innerText = 'Cambio último min: ' + changes.join(' | ');
          } else {
            pill.style.borderLeftColor = '#10b981';
            deltaText.innerText = 'Sin cambios en el último minuto';
          }
        } else {
          deltaText.innerText = 'Monitoreo ejecutivo activo (cada 60s)';
        }

        previousOnlineMap = currentMap;
      } catch {}
    }

    pill.title = 'Clic para actualizar ahora';
    pill.addEventListener('click', refreshOnlinePresence);

    setInterval(refreshOnlinePresence, 60_000);


    // review: v2.1 · Heartbeat condicionado al tiempo de inactividad por rol definido en .env
    setInterval(() => {
      const active = getActiveSession();
      if (active && active.token && isHumanRecentlyActive(active.role)) {
        originalFetch('/api/auth/profile', {
          headers: { Authorization: 'Bearer ' + active.token },
        }).catch(() => {});
      }
    }, 45_000);


    setInterval(() => {
      const active = getActiveSession();
      switch (true) {
        case !swaggerUxEnabled || !active || active.role !== 'ADMIN':
          if (pill.style.display !== 'none') {
            pill.style.display = 'none';
            previousOnlineMap = null;
          }
          break;
        case pill.style.display === 'none':
          refreshOnlinePresence();
          break;
        default:
          break;
      }
    }, 1500);
  }




  // review: v2.0 · Permite arrastrar libremente la pastilla operativa inferior con el mouse y recuerda su posición en localStorage
  function makeElementDraggable(el, storageKey) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') {
        const maxX = Math.max(0, window.innerWidth - 380);
        const maxY = Math.max(0, window.innerHeight - 140);
        el.style.left = Math.min(maxX, Math.max(12, saved.left)) + 'px';
        el.style.top = Math.min(maxY, Math.max(12, saved.top)) + 'px';
        el.style.right = 'auto';
        el.style.bottom = 'auto';
      }
    } catch {}

    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    el.addEventListener('mousedown', (e) => {
      // No iniciar arrastre si el clic fue sobre un botón interno
      if (e.target.closest('button, select, input, a')) return;
      isDragging = true;
      const rect = el.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      el.style.userSelect = 'none';
      el.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const maxX = Math.max(0, window.innerWidth - el.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - el.offsetHeight);
      const newLeft = Math.min(maxX, Math.max(0, e.clientX - offsetX));
      const newTop = Math.min(maxY, Math.max(0, e.clientY - offsetY));

      el.style.left = newLeft + 'px';
      el.style.top = newTop + 'px';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    });

    window.addEventListener('mouseup', () => {
      if (!isDragging) return;
      isDragging = false;
      el.style.userSelect = '';
      el.style.cursor = 'grab';
      const rect = el.getBoundingClientRect();
      localStorage.setItem(
        storageKey,
        JSON.stringify({ left: Math.round(rect.left), top: Math.round(rect.top) }),
      );
    });
  }







  // review: v2.0 · Pastilla operativa para AGENTE y EMPLEADO: lista pendientes urgentes con botón de copiado rápido y alertas en vivo
  function mountOperationalAlertsPill() {
    if (document.getElementById('helpdesk-ops-pill')) return;

    const pill = document.createElement('div');
    pill.id = 'helpdesk-ops-pill';
    pill.style.cssText = [
      'position:fixed',
      'bottom:18px',
      'right:18px',
      'z-index:9999',
      'display:none',
      'width:390px',
      'max-width:92vw',
      'max-height:70vh',
      'overflow-y:auto',
      'background:#0f172a',
      'color:#f8fafc',
      'border:1px solid #334155',
      'border-left:4px solid #38bdf8',
      'border-radius:12px',
      'padding:12px 14px',
      'box-shadow:0 12px 28px rgba(0,0,0,0.5)',
      'font-family:system-ui,-apple-system,sans-serif',
      'font-size:12px',
      'line-height:1.4',
      'cursor:grab',
    ].join(';');

    document.body.appendChild(pill);
    makeElementDraggable(pill, 'helpdesk_ops_pill_pos');

    const PRIORITY_RANK = { URGENTE: 1, ALTA: 2, MEDIA: 3, BAJA: 4 };
    const PRIORITY_BADGE = {
      URGENTE: '#dc2626',
      ALTA: '#ea580c',
      MEDIA: '#2563eb',
      BAJA: '#475569',
    };

    // review: Copia código o UUID al portapapeles y rellena inputs {id} abiertos en Swagger
    function copyTicketReference(code, uuid, btn) {
      const textToCopy = uuid || code;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textToCopy).catch(() => {});
      }

      document
        .querySelectorAll('.opblock.is-open input[type="text"]')
        .forEach((inp) => {
          const placeholder = (inp.placeholder || '').toLowerCase();
          if (placeholder === 'id' || placeholder.includes('uuid')) {
            const setter = Object.getOwnPropertyDescriptor(
              window.HTMLInputElement.prototype,
              'value',
            )?.set;
            if (setter) setter.call(inp, uuid);
            else inp.value = uuid;
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            inp.dispatchEvent(new Event('change', { bubbles: true }));
          }
        });

      const original = btn.innerText;
      btn.innerText = '✅ Copiado (' + code + ')';
      setTimeout(() => {
        btn.innerText = original;
      }, 1600);
    }

 async function refreshOperationalPanel() {
   const active = getActiveSession();
   switch (true) {
     case !swaggerUxEnabled || !active || active.role === 'ADMIN':
       pill.style.display = 'none';
       return;
     default:
       break;
   }

      try {
        const tasksUrl =
          active.role === 'AGENTE'
            ? '/api/tasks?assigneeId=' + encodeURIComponent(active.userId) + '&limit=50'
            : '/api/tasks?limit=50';

          // Antes (Promise.all): Si tenías 3 navegadores abiertos, al mismo instante podían dispararse 
          // hasta 6 consultas paralelas contra el pooler de Supabase (port 6543), 
          // agotando las conexiones disponibles.
          
/*        const [tasksRes, notifRes] = await Promise.all([
          originalFetch(tasksUrl, {
            headers: { Authorization: 'Bearer ' + active.token },
          }),
          originalFetch('/api/notifications?onlyUnread=true', {
            headers: { Authorization: 'Bearer ' + active.token },
          }),
        ]);

        if (!tasksRes.ok || !notifRes.ok) return;
*/
        // Ahora (secuencial): Cada navegador pide primero /api/tasks, 
        // libera esa conexión en milisegundos y recién después 
        // pide /api/notifications?onlyUnread=true, reduciendo a la mitad 
        // la presión concurrente sobre PostgreSQL.

        const tasksRes = await originalFetch(tasksUrl, {
          headers: { Authorization: 'Bearer ' + active.token },
        });
        if (!tasksRes.ok) return;

        const notifRes = await originalFetch('/api/notifications?onlyUnread=true', {
          headers: { Authorization: 'Bearer ' + active.token },
        });
        if (!notifRes.ok) return;


        const tasksPayload = await tasksRes.json();
        const unreadNotifs = await notifRes.json();
        const allTasks = Array.isArray(tasksPayload.data) ? tasksPayload.data : [];

        // review: Filtra tickets pendientes (ABIERTO o EN_PROCESO) y ordena URGENTE primero
        const pendingTasks = allTasks
          .filter((t) => t.status === 'ABIERTO' || t.status === 'EN_PROCESO')
          .sort(
            (a, b) =>
              (PRIORITY_RANK[a.priority] || 9) - (PRIORITY_RANK[b.priority] || 9),
          );

        const hasUrgent = pendingTasks.some((t) => t.priority === 'URGENTE');
        pill.style.borderLeftColor =
          hasUrgent || unreadNotifs.length > 0 ? '#ef4444' : '#10b981';
        pill.style.display = 'block';

        pill.innerHTML = '';

        // Encabezado
        const header = document.createElement('div');
        header.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;font-weight:700;color:#38bdf8;margin-bottom:6px;';
        header.innerHTML =
          '<span>' +
          (active.role === 'AGENTE'
            ? '🛠️ Bandeja Operativa (' + pendingTasks.length + ' pendientes)'
            : '📋 Mis Tickets Activos (' + pendingTasks.length + ')') +
          '</span><span style="color:#fbbf24;">🔔 ' +
          unreadNotifs.length +
          ' nuevas</span>';
        pill.appendChild(header);

        // Lista de pendientes (hasta 5 más urgentes)
        if (pendingTasks.length > 0) {
          const listTitle = document.createElement('div');
          listTitle.style.cssText =
            'font-size:11px;color:#94a3b8;margin-bottom:4px;font-weight:600;';
          listTitle.innerText = 'Prioritarios (clic en código para copiar UUID):';
          pill.appendChild(listTitle);

          pendingTasks.slice(0, 5).forEach((t) => {
            const row = document.createElement('div');
            row.style.cssText =
              'display:flex;align-items:center;justify-content:space-between;gap:6px;background:#1e293b;padding:5px 8px;border-radius:6px;margin-bottom:4px;';

            const left = document.createElement('div');
            left.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            const badgeColor = PRIORITY_BADGE[t.priority] || '#475569';
            left.innerHTML =
              '<span style="background:' +
              badgeColor +
              ';color:#fff;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:700;margin-right:5px;">' +
              t.priority +
              '</span><span style="color:#e2e8f0;">' +
              t.title +
              '</span>';

            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.innerText = '📋 ' + t.code;
            copyBtn.title = 'Copiar UUID (' + t.id + ') y rellenar búsqueda';
            copyBtn.style.cssText =
              'flex-shrink:0;background:#0284c7;color:#fff;border:none;border-radius:5px;padding:3px 7px;font-size:11px;font-weight:700;cursor:pointer;';
            copyBtn.addEventListener('click', () =>
              copyTicketReference(t.code, t.id, copyBtn),
            );

            row.appendChild(left);
            row.appendChild(copyBtn);
            pill.appendChild(row);
          });
        } else {
          const empty = document.createElement('div');
          empty.style.cssText = 'color:#94a3b8;font-size:11px;margin-bottom:6px;';
          empty.innerText = 'Sin tickets urgentes o en proceso pendientes.';
          pill.appendChild(empty);
        }

        // Alertas o recordatorios sin leer (últimas 3)
        if (Array.isArray(unreadNotifs) && unreadNotifs.length > 0) {
          const notifHeader = document.createElement('div');
          notifHeader.style.cssText =
            'display:flex;justify-content:space-between;align-items:center;margin-top:6px;padding-top:6px;border-top:1px solid #334155;font-size:11px;color:#fbbf24;font-weight:700;';
          notifHeader.innerHTML = '<span>Alertas / Recordatorios recientes</span>';

          const markAllBtn = document.createElement('button');
          markAllBtn.type = 'button';
          markAllBtn.innerText = 'Marcar leídas';
          markAllBtn.style.cssText =
            'background:#334155;color:#f8fafc;border:none;border-radius:4px;padding:2px 6px;font-size:10px;cursor:pointer;';
          markAllBtn.addEventListener('click', async () => {
            await originalFetch('/api/notifications/read-all', {
              method: 'PATCH',
              headers: { Authorization: 'Bearer ' + active.token },
            });
            refreshOperationalPanel();
          });
          notifHeader.appendChild(markAllBtn);
          pill.appendChild(notifHeader);

          unreadNotifs.slice(0, 3).forEach((n) => {
            const item = document.createElement('div');
            item.style.cssText =
              'background:#172554;border-left:3px solid #f59e0b;padding:5px 8px;border-radius:5px;margin-top:4px;font-size:11px;';
            item.innerHTML =
              '<div style="font-weight:700;color:#fde68a;">' +
              n.title +
              '</div><div style="color:#dbeafe;">' +
              n.message +
              '</div>';
            pill.appendChild(item);
          });
        }
      } catch {}
    }

    setInterval(refreshOperationalPanel, 30_000);
    setInterval(() => {
      const active = getActiveSession();
      switch (true) {
        case !swaggerUxEnabled || !active || active.role === 'ADMIN':
          if (pill.style.display !== 'none') pill.style.display = 'none';
          break;
        case pill.style.display === 'none':
          refreshOperationalPanel();
          break;
        default:
          break;
      }
    }, 1500);
  }  

  // review: v2.0 · Selector visual de Agentes en PATCH /api/tasks/{id}/assign para el ADMIN
  let cachedAgentsList = null;
  function enhanceAdminAssignSelector() {

    const active = getActiveSession();
    if (!swaggerUxEnabled || !active || active.role !== 'ADMIN') return;


    document.querySelectorAll('.opblock.is-open').forEach((op) => {
      const pathText = (
        op.querySelector('.opblock-summary-path')?.textContent || ''
      ).trim();
      const methodText = (
        op.querySelector('.opblock-summary-method')?.textContent || ''
      )
        .trim()
        .toUpperCase();

      if (methodText !== 'PATCH' || !pathText.endsWith('/assign')) return;

      const textarea = op.querySelector(
        'textarea.body-param__text, .body-param textarea',
      );
      if (!textarea) return;

      const container = textarea.parentElement;
      if (!container || container.querySelector('.helpdesk-agent-picker')) return;

      const pickerWrap = document.createElement('div');
      pickerWrap.className = 'helpdesk-agent-picker';      
      pickerWrap.style.cssText =
        'margin-bottom:8px;display:flex;align-items:center;gap:8px;background:#1e293b;padding:6px 10px;border-radius:6px;border:1px solid #334155;';

      const label = document.createElement('span');
      label.innerText = '👤 Asignar rápido a:';
      label.style.cssText = 'color:#38bdf8;font-size:12px;font-weight:700;';

      const select = document.createElement('select');
      select.style.cssText =
        'flex:1;background:#0f172a;color:#f8fafc;border:1px solid #475569;border-radius:5px;padding:4px 8px;font-size:12px;';
      select.innerHTML = '<option value="">Cargando agentes...</option>';

      pickerWrap.appendChild(label);
      pickerWrap.appendChild(select);
      container.insertBefore(pickerWrap, textarea);

      const populateAgents = async () => {
        if (!cachedAgentsList) {
          const res = await originalFetch('/api/users?role=AGENTE', {
            headers: { Authorization: 'Bearer ' + active.token },
          });
          if (res.ok) cachedAgentsList = await res.json();
        }
        select.innerHTML =
          '<option value="">-- Selecciona un Agente activo --</option>';
        (cachedAgentsList || []).forEach((ag) => {
          const opt = document.createElement('option');
          opt.value = ag.id;
          opt.textContent = ag.name + ' (' + ag.ecorreo + ')';
          select.appendChild(opt);
        });
      };

      populateAgents().catch(() => {});

      select.addEventListener('change', () => {
        if (!select.value) return;
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype,
          'value',
        )?.set;
        const formatted = JSON.stringify({ assigneeId: select.value }, null, 2);
        if (setter) setter.call(textarea, formatted);
        else textarea.value = formatted;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
  }



  // review: v2.1 · Cuenta regresiva visual de inactividad por rol y cierre automático al llegar a 00:00
  function mountIdleCountdownIndicator() {
    if (document.getElementById('helpdesk-idle-badge')) return;

    const badge = document.createElement('span');
    badge.id = 'helpdesk-idle-badge';
    badge.style.cssText = [
      'display:none',
      'margin-left:10px',
      'padding:3px 9px',
      'border-radius:999px',
      'font-size:11px',
      'font-weight:700',
      'font-family:monospace',
      'background:#0f172a',
      'color:#38bdf8',
      'border:1px solid #334155',
    ].join(';');

    setInterval(() => {
      const topbar = document.querySelector('.swagger-ui .topbar-wrapper');
      if (topbar && !document.getElementById('helpdesk-idle-badge')) {
        topbar.appendChild(badge);
      }

      const active = getActiveSession();
      if (!swaggerUxEnabled || !active || !active.token) {
        badge.style.display = 'none';
        return;
      }


      const maxIdleMs = getMaxIdleMsForRole(active.role);
      const elapsedMs = Date.now() - lastHumanActivityAt;
      const remainingMs = Math.max(0, maxIdleMs - elapsedMs);
      const totalSec = Math.ceil(remainingMs / 1000);
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');

      badge.style.display = 'inline-block';

      switch (true) {
        case totalSec === 0: {
          badge.style.background = '#7f1d1d';
          badge.style.color = '#fecaca';
          badge.style.borderColor = '#ef4444';
          badge.innerText = '🔒 Cerrada por inactividad';

          // v2.2 · Colapsa todos los endpoints abiertos al expirar por inactividad
          collapseAllOpenEndpoints();

          const vault = getSessionsVault();
          const current = vault[active.userId];
          if (current?.refreshToken) {
            originalFetch('/api/auth/logout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ refreshToken: current.refreshToken }),
            }).catch(() => {});
          }
          delete vault[active.userId];
          saveSessionsVault(vault);
          setCurrentUserId('');
          applySwaggerAuth('');
          break;
        }

        case totalSec <= 60:
          badge.style.background = '#78350f';
          badge.style.color = '#fde68a';
          badge.style.borderColor = '#f59e0b';
          badge.innerText = '⚠️ Expira en ' + mins + ':' + secs;
          break;

        default:
          badge.style.background = '#0f172a';
          badge.style.color = '#38bdf8';
          badge.style.borderColor = '#334155';
          badge.innerText = '⏳ Inactividad (' + active.role + '): ' + mins + ':' + secs;
          break;
      }
    }, 1000);
  }






  // v2.2 · Barra superior de búsqueda instantánea de endpoints con atajo de teclado Ctrl + K y Escape
  function mountQuickEndpointSearchBar() {
    if (document.getElementById('helpdesk-quick-search-wrap')) return;

    const anchor =
      document.querySelector('.swagger-ui .information-container') ||
      document.querySelector('.swagger-ui .scheme-container') ||
      document.querySelector('.swagger-ui .opblock-tag-section');
    if (!anchor || !anchor.parentElement) return;


    const wrap = document.createElement('div');
    wrap.id = 'helpdesk-quick-search-wrap';
    wrap.className = 'wrapper';
    wrap.style.cssText = [
      'margin:12px auto 6px auto',
      'padding:10px 14px',
      'background:#0f172a',
      'border:1px solid #334155',
      'border-radius:10px',
      'display:flex',
      'align-items:center',
      'gap:10px',
      'box-shadow:0 4px 14px rgba(0,0,0,0.25)',
    ].join(';');

    const icon = document.createElement('span');
    icon.innerText = '🔍';
    icon.style.cssText = 'font-size:15px;';

    const input = document.createElement('input');
    input.id = 'helpdesk-quick-search-input';
    input.type = 'text';
    input.placeholder =
      'Filtrar endpoints por ruta, método o palabra clave (ej. tickets, online, refresh, metrics)... [Ctrl + K]';
    input.style.cssText = [
      'flex:1',
      'background:#1e293b',
      'color:#f8fafc',
      'border:1px solid #475569',
      'border-radius:6px',
      'padding:7px 12px',
      'font-size:13px',
      'outline:none',
    ].join(';');

    const countBadge = document.createElement('span');
    countBadge.id = 'helpdesk-quick-search-count';
    countBadge.style.cssText =
      'font-size:11px;color:#94a3b8;font-weight:600;white-space:nowrap;';

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.innerText = 'Limpiar (Esc)';
    clearBtn.style.cssText = [
      'display:none',
      'background:#334155',
      'color:#f8fafc',
      'border:none',
      'border-radius:6px',
      'padding:6px 10px',
      'font-size:11px',
      'font-weight:600',
      'cursor:pointer',
    ].join(';');

    const applySearchFilter = () => {
      currentSearchQuery = input.value || '';
      clearBtn.style.display = currentSearchQuery.trim() ? 'inline-block' : 'none';

      const active = getActiveSession();
      filterSwaggerByRole(active ? active.role : null);

      const visibleOps = Array.from(document.querySelectorAll('.opblock')).filter(
        (op) => op.style.display !== 'none',
      ).length;
      countBadge.innerText = currentSearchQuery.trim()
        ? visibleOps + ' coincidencias'
        : '';
    };

    input.addEventListener('input', applySearchFilter);

    clearBtn.addEventListener('click', () => {
      input.value = '';
      applySearchFilter();
      input.focus();
    });

    // v2.2 · Atajos de teclado Ctrl + K para enfocar y Escape para limpiar
    window.addEventListener('keydown', (e) => {
      if (!swaggerUxEnabled) return;

      switch (true) {
        case (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k':
          e.preventDefault();
          input.focus();
          input.select();
          break;
        case e.key === 'Escape' && document.activeElement === input:
          input.value = '';
          applySearchFilter();
          input.blur();
          break;
        default:
          break;
      }
    });

    wrap.appendChild(icon);
    wrap.appendChild(input);
    wrap.appendChild(countBadge);
    wrap.appendChild(clearBtn);

    anchor.parentElement.insertBefore(wrap, anchor.nextSibling);


    // v2.2 · Sincroniza visibilidad con el interruptor maestro PATCH /api/swagger-ux
    setInterval(() => {
      switch (swaggerUxEnabled) {
        case false:
          wrap.style.display = 'none';
          if (currentSearchQuery) {
            input.value = '';
            currentSearchQuery = '';
          }
          break;
        default:
          wrap.style.display = 'flex';
          break;
      }
    }, 1000);
  }




  




  window.addEventListener('load', () => {
    setTimeout(() => {
      syncSwaggerUxFlag();
      setInterval(syncSwaggerUxFlag, 15_000);
      loadSessionPolicyFromApi();
      mountSessionToolbar();
      mountQuickEndpointSearchBar();
      mountIdleCountdownIndicator();
      mountExecutivePresencePill();
      mountOperationalAlertsPill();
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
