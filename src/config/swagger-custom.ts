// src/config/swagger-custom.ts
// review: Script personalizado para Swagger UI: bóveda multi-sesión JWT por rol, filtro dinámico de endpoints y mejoras visuales UX

// export const swaggerCustomJsStr = `
export const swaggerCustomJsStr = /* js */ `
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
            metaBox.querySelectorAll('h5, pre').forEach((node) => {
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
        '.swagger-ui .btn.execute.execute-clicked { background-color: #10b981 !important; border-color: #059669 !important; color: #ffffff !important; box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.35) !important; transition: background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease; }',
        '.swagger-ui .btn.execute.execute-clicked:hover { background-color: #059669 !important; }',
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
              const subWrap = document.createElement('div');
              subWrap.className =
                title === 'request duration'
                  ? 'custom-duration-block'
                  : 'custom-headers-block';
              subWrap.appendChild(h5);
              if (siblingContent && siblingContent.tagName !== 'H5') {
                subWrap.appendChild(siblingContent);
              }
              metaBox.appendChild(subWrap);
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



            // [v2.5] Cabecera de vista previa CSV con botón explícito de descarga (funciona incluso con showResponseBody: false)
            const headerBar = document.createElement('div');
            headerBar.style.cssText =
              'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;';

            const title = document.createElement('div');
            title.innerText =
              'Vista previa del reporte (' +
              (downloadLink.download || 'productividad-personal.csv') +
              ')';
            title.style.cssText =
              'color:#38bdf8;font-weight:700;font-size:12px;';

            const dlBtn = document.createElement('a');
            dlBtn.href = downloadLink.href;
            dlBtn.download = downloadLink.download || 'productividad-personal.csv';
            dlBtn.innerText = '⬇️ Descargar CSV';
            dlBtn.style.cssText =
              'background:#059669;color:#ffffff;text-decoration:none;border-radius:5px;padding:4px 10px;font-size:11px;font-weight:700;cursor:pointer;';

            headerBar.appendChild(title);
            headerBar.appendChild(dlBtn);
            wrapper.appendChild(headerBar);


            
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

  // review: Filtra visualmente los endpoints según el rol activo, búsqueda y Modo Enfoque (v2.4)
  function filterSwaggerByRole(role) {
    const sections = document.querySelectorAll('.opblock-tag-section');
    const query = currentSearchQuery.trim().toLowerCase();
    const openOps = swaggerUxEnabled
      ? Array.from(document.querySelectorAll('.opblock.is-open'))
      : [];
    const isFocusMode = openOps.length > 0;

    // v2.4 · Banner superior discreto mientras el Modo Enfoque está activo
    let focusBanner = document.getElementById('helpdesk-focus-banner');
    if (isFocusMode) {
      if (!focusBanner) {
        focusBanner = document.createElement('div');
        focusBanner.id = 'helpdesk-focus-banner';
        focusBanner.className = 'wrapper';
        focusBanner.style.cssText = [
          'margin:6px auto 10px auto',
          'padding:7px 14px',
          'background:#1e293b',
          'border:1px solid #38bdf8',
          'border-radius:8px',
          'display:flex',
          'align-items:center',
          'justify-content:space-between',
          'font-size:12px',
          'color:#e2e8f0',
        ].join(';');

        const msg = document.createElement('span');
        msg.textContent =
          '🎯 Modo Enfoque activo: mostrando únicamente el endpoint en uso.';

        const exitBtn = document.createElement('button');
        exitBtn.type = 'button';
        exitBtn.textContent = '↩️ Ver todos mis endpoints';
        exitBtn.style.cssText = [
          'background:#0284c7',
          'color:#ffffff',
          'border:none',
          'border-radius:5px',
          'padding:4px 10px',
          'font-size:11px',
          'font-weight:700',
          'cursor:pointer',
        ].join(';');


        // [v2.5] Conecta el botón "Ver todos mis endpoints" directamente a la limpieza completa sin rebote
        exitBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          exitFocusAndClearSearch();
          });




        focusBanner.appendChild(msg);
        focusBanner.appendChild(exitBtn);

        const searchWrap = document.getElementById('helpdesk-quick-search-wrap');
        if (searchWrap && searchWrap.parentElement) {
          searchWrap.parentElement.insertBefore(
            focusBanner,
            searchWrap.nextSibling,
          );
        }
      }
      focusBanner.style.display = 'flex';
    } else if (focusBanner) {
      focusBanner.style.display = 'none';
    }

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
        // v2.4 · Si hay un endpoint abierto (Modo Enfoque), ocultar todos los demás
        if (isFocusMode) {
          const isThisOpen = op.classList.contains('is-open');
          op.style.display = isThisOpen ? '' : 'none';
          if (isThisOpen) visibleOpsCount++;
          return;
        }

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
    ADMIN: 7,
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

      // [v2.5] Pinta al costado de "Credenciales Seed (45 tickets...)" el estado real del Seed (INTACT_SEED vs MODIFIED_DATA)
      if (typeof data.totalTickets === 'number') {
        renderLiveTicketDeltaBadge(
          data.totalTickets,
          data.seedBaseline ?? 45,
          data.seedStatus ?? 'UNKNOWN',
        );
      }

      const execPill = document.getElementById('helpdesk-exec-pill');
      const opsPill = document.getElementById('helpdesk-ops-pill');
      const idleBadge = document.getElementById('helpdesk-idle-badge');

      switch (swaggerUxEnabled) {
        case false: {
          if (execPill) execPill.style.display = 'none';
          if (opsPill) opsPill.style.display = 'none';
          if (idleBadge) idleBadge.style.display = 'none';

          const focusBanner = document.getElementById('helpdesk-focus-banner');
          if (focusBanner) focusBanner.style.display = 'none';

          // [v2.5] Oculta también la insignia de control del Seed si el ADMIN apaga las mejoras UX
          const seedBadge = document.getElementById('helpdesk-seed-delta-badge');
          if (seedBadge) seedBadge.style.display = 'none';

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
        }
        default: {
          // [v2.5] Vuelve a mostrar la insignia del Seed si estaba oculta
          const seedBadge = document.getElementById('helpdesk-seed-delta-badge');
          if (seedBadge) seedBadge.style.display = 'inline-block';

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

  // function renderLiveTicketDeltaBadge(totalTickets, seedBaseline, seedStatus) { ... }
  

  // [v2.5] Renderiza junto a "Credenciales Seed (45 tickets...)" una insignia de control para presentaciones/manuales
  function renderLiveTicketDeltaBadge(totalTickets, seedBaseline, seedStatus) {
    const descContainer = document.querySelector('.swagger-ui .info .description');
    if (!descContainer) return;

    // [v2.5] Ubica el nodo <strong> que contiene "Credenciales Seed" sin alterar su texto base
    const strongNodes = Array.from(descContainer.querySelectorAll('strong'));
    const seedStrong = strongNodes.find((el) =>
      (el.textContent || '').includes('Credenciales Seed'),
    );
    if (!seedStrong || !seedStrong.parentElement) return;

    let badge = document.getElementById('helpdesk-seed-delta-badge');
    if (!badge) {
      badge = document.createElement('span');
      badge.id = 'helpdesk-seed-delta-badge';
      badge.style.cssText = [
        'display:inline-block',
        'margin-left:10px',
        'padding:2px 10px',
        'border-radius:999px',
        'font-size:11px',
        'font-weight:700',
        'vertical-align:middle',
      ].join(';');
      seedStrong.parentElement.appendChild(badge);
    }

    const diff = totalTickets - seedBaseline;

    switch (seedStatus) {
      case 'INTACT_SEED':
        // [v2.5] Estado 1: BD conserva exactamente los 45 tickets originales sin ediciones posteriores
        badge.style.background = '#065f46';
        badge.style.color = '#d1fae5';
        badge.style.border = '1px solid #10b981';
        badge.textContent = '✓ Seed base intacto (' + totalTickets + ' tickets)';
        break;

      case 'MODIFIED_DATA': {
        // [v2.5] Estado 2: Hubo altas/bajas de tickets o ediciones sobre los registros base del Seed
        const detail =
          diff !== 0
            ? (diff > 0 ? '+' + diff : String(diff)) + ' respecto al Seed'
            : 'registros base editados';
        badge.style.background = '#78350f';
        badge.style.color = '#fde68a';
        badge.style.border = '1px solid #f59e0b';
        badge.textContent =
          '⚠️ BD con cambios: ' + totalTickets + ' tickets (' + detail + ')';
        break;
      }

      default:
        // [v2.5] Estado de respaldo si no se pudo determinar la consulta en BD
        badge.style.background = '#1e293b';
        badge.style.color = '#94a3b8';
        badge.style.border = '1px solid #475569';
        badge.textContent = 'BD actual: ' + totalTickets + ' tickets';
        break;
    }
  }


  
  // v2.4 · Aplica visibilidad granular priorizando la preferencia guardada del usuario logueado sobre .env
  // [2.6.1 · UPDATE] Aplica visibilidad UX personalizada exclusivamente para usuarios logueados desde PostgreSQL (users.preferences)
  async function syncSwaggerSectionsVisibility() {
    try {
      const active = getActiveSession();
      let styleEl = document.getElementById('swagger-sections-visibility');

      // [2.6.1 · NEW] Sin sesión activa no se ocultan secciones ni se consulta endpoint público obsoleto
      if (!active || !active.token) {
        if (styleEl) styleEl.textContent = '';
        return;
      }

      const res = await originalFetch('/api/swagger-ux/sections', {
        headers: { Authorization: 'Bearer ' + active.token },
      });
      if (!res.ok) return;

      const cfg = await res.json();
      if (!cfg) return;

      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'swagger-sections-visibility';
        document.head.appendChild(styleEl);
      }

      const rules = [];
      // '.swagger-ui .responses-inner > div:has(.request-url), .swagger-ui .request-url, .swagger-ui h4:has(+ .request-url), .swagger-ui .responses-wrapper .request-url { display: none !important; }',
      
      if (cfg.showCurl === false) {
        rules.push(
          '.swagger-ui .custom-order-curl, .swagger-ui .responses-inner > div:not(.custom-order-server):has(textarea.curl), .swagger-ui h4:has(+ .curl-command textarea.curl) { display: none !important; }',
        );
      }

      if (cfg.showRequestUrl === false) {
        rules.push(
          '.swagger-ui .request-url, .swagger-ui h4:has(+ .request-url) { display: none !important; }',
        );
      }
      if (cfg.showServerResponse === false) {
        const hasAnyInnerDetail =
          cfg.showResponseBody !== false ||
          cfg.showResponseHeaders !== false ||
          cfg.showRequestDuration !== false;

        if (hasAnyInnerDetail) {
          rules.push(
            '.swagger-ui h4:has(+ table.live-responses-table), .swagger-ui table.live-responses-table > thead, .swagger-ui table.live-responses-table td.response-col_status, .swagger-ui table.live-responses-table td.response-col_links { display: none !important; }',
          );
        } else {
          rules.push(
            '.swagger-ui table.live-responses-table, .swagger-ui h4:has(+ table.live-responses-table), .swagger-ui .custom-extracted-meta { display: none !important; }',
          );
        }
      }
      if (cfg.showResponseBody === false) {
        rules.push(
          '.swagger-ui table.live-responses-table td.response-col_description > div:has(.highlight-code), .swagger-ui table.live-responses-table td.response-col_description > h5:first-of-type { display: none !important; }',
        );
      }
      if (cfg.showResponseHeaders === false) {
        rules.push(
          '.swagger-ui .custom-headers-block, .swagger-ui table.live-responses-table td.response-col_description > div:nth-of-type(2):has(h5) { display: none !important; }',
        );
      }
      if (cfg.showRequestDuration === false) {
        rules.push(
          '.swagger-ui .custom-duration-block, .swagger-ui table.live-responses-table td.response-col_description > div:nth-of-type(3):has(h5) { display: none !important; }',
        );
      }
      if (cfg.showResponsesSpec === false) {
        rules.push(
          '.swagger-ui table.responses-table:not(.live-responses-table) { display: none !important; }',
        );
      }

      styleEl.textContent = rules.join(' ');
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

    // review: v2.1 a v2.4 · Si el access_token expiró (401), intentar renovar silenciosamente; si falla, limpiar sesión caducada
    if (response.status === 401 && active && !isAuthPublicRoute) {
      const renewedToken = active.refreshToken
        ? await trySilentTokenRefresh(active)
        : null;

      if (renewedToken) {
        const retryHeaders = new Headers(init.headers || {});
        retryHeaders.set('Authorization', 'Bearer ' + renewedToken);
        response = await originalFetch(input, { ...init, headers: retryHeaders });
      } else {
        const vault = getSessionsVault();
        delete vault[active.userId];
        saveSessionsVault(vault);
        setCurrentUserId('');
        applySwaggerAuth('');
        collapseAllOpenEndpoints();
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

          void syncSwaggerSectionsVisibility();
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

    
    // review: v2.1, v2.3 & v2.4 · Sincroniza al instante y guarda preferencia por usuario
    // [v2.6.1 · UPDATE] Sincroniza preferencias visuales desde PostgreSQL al guardar PATCH /api/users/me
    if (
      url.includes('/users/me') &&
      (init.method || 'GET').toUpperCase() === 'PATCH' &&
      response.ok
    ) {
      void syncSwaggerSectionsVisibility();
    }

    // [v2.6.1 · UPDATE] Sincroniza al instante desde PostgreSQL tras PATCH /api/swagger-ux o /swagger-ux/sections
    if (url.includes('/swagger-ux') && response.ok) {
      void syncSwaggerUxFlag();
      void syncSwaggerSectionsVisibility();
    }

    return response;
  };




  // v2.2 · Minimiza (colapsa) todos los endpoints abiertos en Swagger al cerrar sesión o expirar por inactividad
  // src/config/swagger-custom.ts

  // [v2.5] Bandera que evita que el listener automático de clic reescriba el buscador mientras cerramos el Modo Enfoque
  let isResettingFocus = false;

  // v2.2 · Minimiza (colapsa) todos los endpoints abiertos en Swagger al cerrar sesión o expirar por inactividad
  function collapseAllOpenEndpoints() {
    document
      .querySelectorAll('.opblock.is-open .opblock-summary')
      .forEach((summary) => summary.click());
  }

  // [v2.5] Función maestra para salir del Modo Enfoque, colapsar endpoints y limpiar el buscador sin rebote
  function exitFocusAndClearSearch() {
    isResettingFocus = true;
    collapseAllOpenEndpoints();

    const searchInput = document.getElementById('helpdesk-quick-search-input');
    if (searchInput) {
      searchInput.value = '';
    }
    currentSearchQuery = '';

    const countBadge = document.getElementById('helpdesk-quick-search-count');
    if (countBadge) countBadge.innerText = '';

    const focusBanner = document.getElementById('helpdesk-focus-banner');
    if (focusBanner) focusBanner.style.display = 'none';

    if (window.location.hash) {
      history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search,
      );
    }

    const active = getActiveSession();
    filterSwaggerByRole(active ? active.role : null);

    // [v2.5] Segundo barrido tras la animación de Swagger (120 ms) y liberación de bandera
    setTimeout(() => {
      document.querySelectorAll('.opblock.is-open').forEach((op) => {
        op.classList.remove('is-open');
        const body = op.querySelector('.opblock-body');
        if (body) body.style.display = 'none';
      });
      if (searchInput) searchInput.value = '';
      currentSearchQuery = '';
      const act = getActiveSession();
      filterSwaggerByRole(act ? act.role : null);
      isResettingFocus = false;
    }, 120);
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
        void syncSwaggerSectionsVisibility();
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
  // [v2.6 · UPDATE] Rellena automáticamente el JSON de PATCH /api/users/me con datos y preferencias persistentes en PostgreSQL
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
          const { preferencesUpdatedAt, ...cleanPrefs } =
            profile.preferences || {};

          const payload = {
            name: profile.name || active.name || '',
            ecorreo: profile.ecorreo || active.email || '',
            phone: profile.phone || '',
            preferences: {
              showCurl: true,
              showRequestUrl: true,
              showServerResponse: true,
              showResponseBody: true,
              showResponseHeaders: true,
              showRequestDuration: true,
              showResponsesSpec: true,
              ...cleanPrefs,
            },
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


    // review: Observador DOM que aplica Modo Enfoque, mejoras UX, compacta cajas JSON, autocompleta /users/me y renderiza CSV
    const uiObserver = new MutationObserver(() => {
      const currentActive = getActiveSession();
      filterSwaggerByRole(currentActive ? currentActive.role : null);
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

    // [2.6.1 · NEW] Bandeja de notificaciones/mensajes recibidos por el ADMIN
    const adminNotifBox = document.createElement('div');
    adminNotifBox.style.cssText = 'margin-top:6px;';

    pill.appendChild(header);
    pill.appendChild(summaryText);
    pill.appendChild(deltaText);
    pill.appendChild(adminNotifBox);
    document.body.appendChild(pill);



    // review: v2.0 · Activa el arrastre libre para la pastilla ejecutiva del ADMIN y guarda su posición
    makeElementDraggable(pill, 'helpdesk_exec_pill_pos');    

    let previousOnlineMap = null;



    // [2.6.1 · NEW] Control de minimizado y expansión automática de la pastilla ejecutiva (ADMIN)
    let isExecMinimized = false;
    let lastAdminNotifSignature = '';

    const toggleExecBtn = document.createElement('button');
    toggleExecBtn.type = 'button';
    toggleExecBtn.textContent = '➖';
    toggleExecBtn.title = 'Minimizar ventana';
    toggleExecBtn.style.cssText =
      'background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:4px;padding:1px 6px;font-size:11px;font-weight:700;cursor:pointer;';

    function setExecMinimized(minimized) {
      isExecMinimized = minimized;
      summaryText.style.display = minimized ? 'none' : 'block';
      deltaText.style.display = minimized ? 'none' : 'block';
      adminNotifBox.style.display = minimized ? 'none' : 'block';
      toggleExecBtn.textContent = minimized ? '➕' : '➖';
      toggleExecBtn.title = minimized
        ? 'Ampliar al tamaño predeterminado'
        : 'Minimizar ventana';
    }


    toggleExecBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      setExecMinimized(!isExecMinimized);
    });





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



        // [2.6.1 · UPDATE] Encabezado con botón Minimizar (➖) / Ampliar (➕)
        header.innerHTML = '';
        const titleSpan = document.createElement('span');
        titleSpan.textContent = '🟢 Personal en línea: ' + data.totalOnline;

        const rightGroup = document.createElement('span');
        rightGroup.style.cssText = 'display:flex;align-items:center;gap:6px;';

        const timeSpan = document.createElement('span');
        timeSpan.style.cssText = 'color:#94a3b8;font-weight:400;';
        timeSpan.textContent = timeStr;

        rightGroup.appendChild(timeSpan);
        rightGroup.appendChild(toggleExecBtn);
        header.appendChild(titleSpan);
        header.appendChild(rightGroup);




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
            // [2.6.1 · NEW] Expande automáticamente la ventana al detectar ingreso o salida de personal
            if (isExecMinimized) setExecMinimized(false);
            pill.style.borderLeftColor = '#f59e0b';
            deltaText.innerText = 'Cambio último min: ' + changes.join(' | ');
          

          } else {
            pill.style.borderLeftColor = '#10b981';
            deltaText.innerText = 'Sin cambios en el último minuto';
          }
        } else {
          deltaText.innerText = 'Monitoreo ejecutivo activo (cada 30s)';
        }

        previousOnlineMap = currentMap;




        // [2.6.1 · NEW] Consulta notificaciones/mensajes dirigidos al ADMIN y auto-expande si estaba minimizada
        const notifRes = await originalFetch('/api/notifications?onlyUnread=true', {
          headers: { Authorization: 'Bearer ' + active.token },
        });
        if (notifRes.ok) {
          const unreadAdminNotifs = await notifRes.json();
          const list = Array.isArray(unreadAdminNotifs) ? unreadAdminNotifs : [];

          const currentSig = list
            .map((n) => n.id)
            .sort()
            .join(',');

          const hasNewAdminMsg =
            lastAdminNotifSignature !== '' &&
            currentSig !== lastAdminNotifSignature &&
            list.length > 0;

          lastAdminNotifSignature = currentSig;

          if (hasNewAdminMsg) {
            if (isExecMinimized) setExecMinimized(false);
            pill.style.borderLeftColor = '#ef4444';
          }

          adminNotifBox.innerHTML = '';
          if (list.length > 0) {
            const nHead = document.createElement('div');
            nHead.style.cssText =
              'display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid #334155;font-size:11px;color:#fbbf24;font-weight:700;';
            nHead.innerHTML = '<span>🔔 Mensajes / Alertas (' + list.length + ')</span>';

            const readAllAdminBtn = document.createElement('button');
            readAllAdminBtn.type = 'button';
            readAllAdminBtn.textContent = 'Marcar leídas';
            readAllAdminBtn.style.cssText =
              'background:#334155;color:#f8fafc;border:none;border-radius:4px;padding:2px 6px;font-size:10px;cursor:pointer;';
            readAllAdminBtn.addEventListener('click', async (ev) => {
              ev.stopPropagation();
              await originalFetch('/api/notifications/read-all', {
                method: 'PATCH',
                headers: { Authorization: 'Bearer ' + active.token },
              });
              void refreshOnlinePresence();
            });
            nHead.appendChild(readAllAdminBtn);
            adminNotifBox.appendChild(nHead);

            list.slice(0, 3).forEach((n) => {
              const item = document.createElement('div');
              item.style.cssText =
                'background:#172554;border-left:3px solid #f59e0b;padding:6px 8px;border-radius:5px;margin-top:5px;font-size:11px;';

              const topRow = document.createElement('div');
              topRow.style.cssText =
                'display:flex;justify-content:space-between;align-items:flex-start;gap:6px;';

              const nTitle = document.createElement('div');
              nTitle.style.cssText = 'font-weight:700;color:#fde68a;';
              nTitle.textContent = n.title;

              const ackBtn = document.createElement('button');
              ackBtn.type = 'button';
              ackBtn.textContent = '✅ Enterado';
              ackBtn.style.cssText =
                'flex-shrink:0;background:#059669;color:#ffffff;border:none;border-radius:4px;padding:2px 7px;font-size:10px;font-weight:700;cursor:pointer;';
              ackBtn.addEventListener('click', async (ev) => {
                ev.stopPropagation();
                ackBtn.disabled = true;
                ackBtn.textContent = '⏳...';
                await originalFetch(
                  '/api/notifications/' + encodeURIComponent(n.id) + '/read',
                  {
                    method: 'PATCH',
                    headers: { Authorization: 'Bearer ' + active.token },
                  },
                );
                void refreshOnlinePresence();
              });

              topRow.appendChild(nTitle);
              topRow.appendChild(ackBtn);

              const nMsg = document.createElement('div');
              nMsg.style.cssText = 'color:#dbeafe;margin-top:3px;';
              nMsg.textContent = n.message;

              item.appendChild(topRow);
              item.appendChild(nMsg);
              adminNotifBox.appendChild(item);
            });
          }
        }






      } catch {}
    }

    pill.title = 'Clic para actualizar ahora';
    pill.addEventListener('click', refreshOnlinePresence);


    // setInterval(refreshOnlinePresence, 60_000);
    // [v2.7.0 · UPDATE] Refresco de presencia y mensajes ADMIN cada 30 segundos
    setInterval(refreshOnlinePresence, 30_000);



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

    // [2.6.1 · NEW] Estado de minimizado y firma de notificaciones para auto-expansión (AGENTE / EMPLEADO)
    let isOpsMinimized = false;



    // [v2.7.0 · NEW] Suscripción en tiempo real SSE + Fallback automático a polling (30s)
    let notifEventSource = null;
    let notifStreamUserId = null;
    let opsFallbackTimer = null;
    let sseReconnectTimer = null;

    function stopOpsFallbackPolling() {
      if (opsFallbackTimer) {
        clearInterval(opsFallbackTimer);
        opsFallbackTimer = null;
      }
    }

    function startOpsFallbackPolling() {
      if (opsFallbackTimer) return;
      opsFallbackTimer = setInterval(refreshOperationalPanel, 30_000);
    }

    function closeNotificationStream() {
      if (sseReconnectTimer) {
        clearTimeout(sseReconnectTimer);
        sseReconnectTimer = null;
      }
      if (notifEventSource) {
        try {
          notifEventSource.close();
        } catch {
          // Ignorar cierre previo
        }
        notifEventSource = null;
      }
      notifStreamUserId = null;
    }

    async function ensureNotificationStream(active) {
      if (!swaggerUxEnabled || !active || !active.token) {
        closeNotificationStream();
        stopOpsFallbackPolling();
        return;
      }

      if (typeof window.EventSource !== 'function') {
        startOpsFallbackPolling();
        return;
      }

      if (
        notifEventSource &&
        notifStreamUserId === active.userId &&
        notifEventSource.readyState !== EventSource.CLOSED
      ) {
        return;
      }

      closeNotificationStream();

      try {
        // const res = await fetch('/api/auth/stream-token', {
        const res = await originalFetch('/api/auth/stream-token', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + active.token },
        });
        if (!res.ok) {
          startOpsFallbackPolling();
          return;
        }
        const data = await res.json();
        if (!data || !data.streamToken) {
          startOpsFallbackPolling();
          return;
        }

        const es = new EventSource(
          '/api/notifications/stream?streamToken=' +
            encodeURIComponent(data.streamToken),
        );
        notifEventSource = es;
        notifStreamUserId = active.userId;

        es.onopen = () => {
          // Túnel SSE activo: apaga polling repetitivo para ahorrar tráfico HTTP
          stopOpsFallbackPolling();
        };

        es.addEventListener('notification', () => {
          // Alerta recibida en tiempo real (<100 ms): refresca bandeja al instante
          refreshOperationalPanel();
          if (typeof refreshOnlinePresence === 'function') {
            refreshOnlinePresence();
          }
        });

        es.onerror = () => {
          // Proxy o red cortó SSE: activa polling de respaldo y programa reconexión
          closeNotificationStream();
          startOpsFallbackPolling();
          sseReconnectTimer = setTimeout(() => {
            const current = getActiveSession();
            if (current && swaggerUxEnabled) {
              ensureNotificationStream(current);
            }
          }, 15_000);
        };
      } catch {
        startOpsFallbackPolling();
      }
    }







    let lastNotifIdsSignature = '';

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



      // [v2.7.0 · UPDATE] Habilita Bandeja Operativa también para ADMIN (posicionada arriba de Personal en línea)
      
         switch (true) {
          case !swaggerUxEnabled || !active:
            pill.style.display = 'none';
            isOpsMinimized = false;
            lastNotifIdsSignature = '';
            closeNotificationStream();
            stopOpsFallbackPolling();
            return;
          default:
            if (!localStorage.getItem('helpdesk_ops_pill_pos')) {
              pill.style.bottom = active.role === 'ADMIN' ? '165px' : '18px';
            }
            void ensureNotificationStream(active);
            break;
        }



      try {
        const tasksUrl =
          active.role === 'AGENTE'
            ? '/api/tasks?assigneeId=' + encodeURIComponent(active.userId) + '&limit=50'
            : '/api/tasks?limit=50';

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

        // [2.6.1 · NEW] Detecta llegada de nuevos mensajes/comunicados y expande la ventana si estaba minimizada
        const currentNotifSignature = (Array.isArray(unreadNotifs) ? unreadNotifs : [])
          .map((n) => n.id)
          .sort()
          .join(',');

        const hasNewIncomingMessage =
          lastNotifIdsSignature !== '' &&
          currentNotifSignature !== lastNotifIdsSignature &&
          Array.isArray(unreadNotifs) &&
          unreadNotifs.length > 0;

        lastNotifIdsSignature = currentNotifSignature;

        if (hasNewIncomingMessage && isOpsMinimized) {
          isOpsMinimized = false;
        }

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

        // [2.6.1 · UPDATE] Encabezado con botón Minimizar (➖) / Ampliar (➕)
        const header = document.createElement('div');
        header.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:700;color:#38bdf8;margin-bottom:' +
          (isOpsMinimized ? '0' : '6px') +
          ';';

        const leftTitle = document.createElement('span');



        // [v2.7.0 · UPDATE] Título adaptado a ADMIN, AGENTE y EMPLEADO
        leftTitle.textContent =
          active.role === 'ADMIN'
            ? '🛠️ Supervisión Global (' + pendingTasks.length + ' pendientes)'
            : active.role === 'AGENTE'
            ? '🛠️ Bandeja Operativa (' + pendingTasks.length + ' pendientes)'
            : '📋 Mis Tickets Activos (' + pendingTasks.length + ')';



        const rightControls = document.createElement('span');
        rightControls.style.cssText = 'display:flex;align-items:center;gap:6px;';

        const unreadBadge = document.createElement('span');
        unreadBadge.style.color = '#fbbf24';
        unreadBadge.textContent = '🔔 ' + unreadNotifs.length + ' nuevas';

        const toggleOpsBtn = document.createElement('button');
        toggleOpsBtn.type = 'button';
        toggleOpsBtn.textContent = isOpsMinimized ? '➕' : '➖';
        toggleOpsBtn.title = isOpsMinimized
          ? 'Ampliar al tamaño predeterminado'
          : 'Minimizar ventana';
        toggleOpsBtn.style.cssText =
          'background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:4px;padding:1px 6px;font-size:11px;font-weight:700;cursor:pointer;';

        rightControls.appendChild(unreadBadge);
        rightControls.appendChild(toggleOpsBtn);
        header.appendChild(leftTitle);
        header.appendChild(rightControls);
        pill.appendChild(header);

        // [2.6.1 · NEW] Contenedor plegable para minimizar/ampliar al tamaño predeterminado
        const bodyContainer = document.createElement('div');
        bodyContainer.style.display = isOpsMinimized ? 'none' : 'block';
        pill.appendChild(bodyContainer);

        toggleOpsBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          isOpsMinimized = !isOpsMinimized;
          bodyContainer.style.display = isOpsMinimized ? 'none' : 'block';
          header.style.marginBottom = isOpsMinimized ? '0' : '6px';
          toggleOpsBtn.textContent = isOpsMinimized ? '➕' : '➖';
          toggleOpsBtn.title = isOpsMinimized
            ? 'Ampliar al tamaño predeterminado'
            : 'Minimizar ventana';
        });

        // Lista de pendientes (hasta 5 más urgentes)
        if (pendingTasks.length > 0) {
          const listTitle = document.createElement('div');
          listTitle.style.cssText =
            'font-size:11px;color:#94a3b8;margin-bottom:4px;font-weight:600;';
          listTitle.innerText = 'Prioritarios (clic en código para copiar UUID):';
          bodyContainer.appendChild(listTitle);

          pendingTasks.slice(0, 5).forEach((t) => {
            const row = document.createElement('div');
            row.style.cssText =
              'display:flex;align-items:center;justify-content:space-between;gap:6px;background:#1e293b;padding:5px 8px;border-radius:6px;margin-bottom:4px;';

            const left = document.createElement('div');
            left.style.cssText =
              'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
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
            bodyContainer.appendChild(row);
          });
        } else {
          const empty = document.createElement('div');
          empty.style.cssText = 'color:#94a3b8;font-size:11px;margin-bottom:6px;';
          empty.innerText = 'Sin tickets urgentes o en proceso pendientes.';
          bodyContainer.appendChild(empty);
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
          bodyContainer.appendChild(notifHeader);



          // [BLOQUE UI-A] Renderiza cada notificación pendiente con botón "✅ Enterado" (blindado contra XSS)
          unreadNotifs.slice(0, 3).forEach((n) => {
            const item = document.createElement('div');
            item.style.cssText =
              'background:#172554;border-left:3px solid #f59e0b;padding:6px 8px;border-radius:5px;margin-top:5px;font-size:11px;';

            const topRow = document.createElement('div');
            topRow.style.cssText =
              'display:flex;justify-content:space-between;align-items:flex-start;gap:6px;';

            const nTitle = document.createElement('div');
            nTitle.style.cssText = 'font-weight:700;color:#fde68a;';
            nTitle.textContent = n.title;

            const ackBtn = document.createElement('button');
            ackBtn.type = 'button';
            ackBtn.textContent = '✅ Enterado';
            ackBtn.title = 'Confirmar lectura y registrar constancia en el ticket';
            ackBtn.style.cssText =
              'flex-shrink:0;background:#059669;color:#ffffff;border:none;border-radius:4px;padding:2px 7px;font-size:10px;font-weight:700;cursor:pointer;';
            ackBtn.addEventListener('click', async () => {
              ackBtn.disabled = true;
              ackBtn.textContent = '⏳...';
              await originalFetch(
                '/api/notifications/' + encodeURIComponent(n.id) + '/read',
                {
                  method: 'PATCH',
                  headers: { Authorization: 'Bearer ' + active.token },
                },
              );
              refreshOperationalPanel();
            });

            topRow.appendChild(nTitle);
            topRow.appendChild(ackBtn);

            const nMsg = document.createElement('div');
            nMsg.style.cssText = 'color:#dbeafe;margin-top:3px;';
            nMsg.textContent = n.message;

            item.appendChild(topRow);
            item.appendChild(nMsg);
            bodyContainer.appendChild(item);
          });
        }
      } catch {}
    }

    // setInterval(refreshOperationalPanel, 30_000);


    // [v2.7.0 · UPDATE] Inicia con polling de respaldo (30s) y lo apaga automáticamente en cuanto SSE conecta
    startOpsFallbackPolling();

    // [v2.7.0 · UPDATE] No ocultar la bandeja operativa cuando el rol activo es ADMIN y cerrar SSE al salir
    setInterval(() => {
      const active = getActiveSession();
      switch (true) {
        case !swaggerUxEnabled || !active:
          if (pill.style.display !== 'none') pill.style.display = 'none';
          closeNotificationStream();
          stopOpsFallbackPolling();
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



    clearBtn.addEventListener('click', (e) => {
      e.preventDefault();
      exitFocusAndClearSearch();
      input.focus();
    });

    // v2.2 & [v2.5] Atajos Ctrl + K (buscar) y Escape global (limpiar filtro y salir de Modo Enfoque)
    window.addEventListener(
      'keydown',
      (e) => {
        if (!swaggerUxEnabled) return;

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          input.focus();
          input.select();
          return;
        }

        if (e.key === 'Escape') {
          const broadcastModal = document.getElementById('helpdesk-broadcast-modal');
          if (broadcastModal && broadcastModal.style.display === 'flex') {
            broadcastModal.style.display = 'none';
            return;
          }

          if (
            input.value.trim().length > 0 ||
            currentSearchQuery.trim().length > 0 ||
            document.querySelector('.opblock.is-open')
          ) {
            e.preventDefault();
            exitFocusAndClearSearch();
            if (document.activeElement === input) input.blur();
          }
        }
      },
      true,
    );



    wrap.appendChild(icon);
    wrap.appendChild(input);
    wrap.appendChild(countBadge);
    wrap.appendChild(clearBtn);

    // v2.3 · Botón ejecutivo para desplegar el Dashboard KPI en vivo (solo ADMIN y AGENTE)
    const kpiToggleBtn = document.createElement('button');
    kpiToggleBtn.id = 'helpdesk-kpi-toggle-btn';
    kpiToggleBtn.type = 'button';
    kpiToggleBtn.textContent = '📊 Resumen en Vivo';
    kpiToggleBtn.style.cssText = [
      'display:none',
      'background:#0284c7',
      'color:#ffffff',
      'border:1px solid #38bdf8',
      'border-radius:6px',
      'padding:7px 12px',
      'font-size:12px',
      'font-weight:700',
      'cursor:pointer',
      'white-space:nowrap',
    ].join(';');

    
    wrap.appendChild(kpiToggleBtn);



    // [BLOQUE UI-B] Botón ejecutivo para abrir el Modal de Comunicados Masivos (solo ADMIN y AGENTE)
    const broadcastBtn = document.createElement('button');
    broadcastBtn.id = 'helpdesk-broadcast-btn';
    broadcastBtn.type = 'button';
    broadcastBtn.textContent = '📢 Comunicado';
    broadcastBtn.style.cssText = [
      'display:none',
      'background:#7c3aed',
      'color:#ffffff',
      'border:1px solid #a78bfa',
      'border-radius:6px',
      'padding:7px 12px',
      'font-size:12px',
      'font-weight:700',
      'cursor:pointer',
      'white-space:nowrap',
    ].join(';');
    wrap.appendChild(broadcastBtn);






    // [v2.6 · NEW] Botón emergente exclusivo del ADMIN para cerrar accesos por mantenimiento o registro de usuarios
    const maintenanceBtn = document.createElement('button');
    maintenanceBtn.id = 'helpdesk-maintenance-btn';
    maintenanceBtn.type = 'button';
    maintenanceBtn.textContent = '🛡️ Control Acceso';
    maintenanceBtn.style.cssText = [
      'display:none',
      'background:#b45309',
      'color:#ffffff',
      'border:1px solid #f59e0b',
      'border-radius:6px',
      'padding:7px 12px',
      'font-size:12px',
      'font-weight:700',
      'cursor:pointer',
      'white-space:nowrap',
    ].join(';');
    wrap.appendChild(maintenanceBtn);





    anchor.parentElement.insertBefore(wrap, anchor.nextSibling);

    // v2.3 · Inicializa panel visual KPI y modal de comunicados masivos
    const kpiController = mountLiveKpiDashboard(kpiToggleBtn, wrap);
    const broadcastController = mountBroadcastModal(broadcastBtn);
    // [v2.6 · NEW] Inicializa modal emergente de Control de Acceso / Mantenimiento
    const accessControlController = mountAccessControlModal(maintenanceBtn);

    // v2.2, v2.3 & [v2.6 · UPDATE] Sincroniza visibilidad de barra, KPI, Comunicado y Control de Acceso
    setInterval(() => {
      const active = getActiveSession();
      const canViewKpi = Boolean(
        swaggerUxEnabled &&
          active &&
          (active.role === 'ADMIN' || active.role === 'AGENTE'),
      );
      const isAdmin = Boolean(
        swaggerUxEnabled && active && active.role === 'ADMIN',
      );

      switch (swaggerUxEnabled) {
        case false:
          wrap.style.display = 'none';
          kpiToggleBtn.style.display = 'none';
          broadcastBtn.style.display = 'none';
          maintenanceBtn.style.display = 'none';
          kpiController.hide();
          broadcastController.hide();
          accessControlController.hide();
          if (currentSearchQuery) {
            input.value = '';
            currentSearchQuery = '';
          }
          break;
        default:
          wrap.style.display = 'flex';
          switch (canViewKpi) {
            case true:
              kpiToggleBtn.style.display = 'inline-block';
              broadcastBtn.style.display = 'inline-block';
              break;
            default:
              kpiToggleBtn.style.display = 'none';
              broadcastBtn.style.display = 'none';
              kpiController.hide();
              broadcastController.hide();
              break;
          }

          if (isAdmin) {
            maintenanceBtn.style.display = 'inline-block';
          } else {
            maintenanceBtn.style.display = 'none';
            accessControlController.hide();
          }
          break;
      }
    }, 1000);





    // v2.4.1 · Al abrir cualquier endpoint, escribe su ruta en el buscador superior; al cerrarlo, limpia el filtro
    function bindAutoSearchOnEndpointToggle(inputEl, applySearchFn) {
      if (document.body.dataset.autoSearchBound === 'true') return;
      document.body.dataset.autoSearchBound = 'true';

      document.addEventListener('click', (e) => {
        // [v2.5] Ignora clics sintéticos generados al limpiar o salir del Modo Enfoque
        if (!swaggerUxEnabled || isResettingFocus) return;

        const summary = e.target.closest('.opblock-summary');
        if (!summary) return;

        const opblock = summary.closest('.opblock');
        if (!opblock) return;

        setTimeout(() => {
          const isNowOpen = opblock.classList.contains('is-open');
          const pathText = (
            opblock.querySelector('.opblock-summary-path')?.textContent || ''
          ).trim();

          if (isNowOpen && pathText) {
            inputEl.value = pathText;
            applySearchFn();
          } else if (!document.querySelector('.opblock.is-open')) {
            inputEl.value = '';
            applySearchFn();
          }
        }, 60);
      });
    }

    bindAutoSearchOnEndpointToggle(input, applySearchFilter);

  }





    // v2.3 · Panel visual KPI en vivo conectado a GET /api/tasks/metrics (blindado contra XSS)
  function mountLiveKpiDashboard(toggleBtn, searchWrap) {
    let panel = document.getElementById('helpdesk-kpi-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'helpdesk-kpi-panel';
      panel.className = 'wrapper';
      panel.style.cssText = [
        'display:none',
        'margin:8px auto 14px auto',
        'padding:16px 18px',
        'background:#0f172a',
        'color:#f8fafc',
        'border:1px solid #334155',
        'border-top:3px solid #38bdf8',
        'border-radius:10px',
        'box-shadow:0 10px 25px rgba(0,0,0,0.35)',
        'font-family:system-ui,-apple-system,sans-serif',
      ].join(';');
      searchWrap.parentElement.insertBefore(panel, searchWrap.nextSibling);
    }

    let isOpen = false;
    // [v2.5] Caché de última lectura KPI para apertura inmediata (0 ms) al reabrir el Dashboard
    let lastMetricsData = null;

    const hidePanel = () => {
      isOpen = false;
      panel.style.display = 'none';
      toggleBtn.textContent = '📊 Resumen en Vivo';
      toggleBtn.style.background = '#0284c7';
    };

    const sanitizeHexColor = (raw) => {
      const val = String(raw || '').trim();
      return /^#[0-9a-fA-F]{3,8}$/.test(val) ? val : '#64748b';
    };

    const buildKpiCard = (label, valueText, subText, accentColor) => {
      const card = document.createElement('div');
      card.style.cssText = [
        'background:#1e293b',
        'border:1px solid #334155',
        'border-left:4px solid ' + accentColor,
        'border-radius:8px',
        'padding:10px 12px',
      ].join(';');

      const lbl = document.createElement('div');
      lbl.style.cssText = 'font-size:11px;color:#94a3b8;font-weight:600;';
      lbl.textContent = label;

      const val = document.createElement('div');
      val.style.cssText =
        'font-size:20px;font-weight:800;color:#f8fafc;margin:3px 0;';
      val.textContent = valueText;

      const sub = document.createElement('div');
      sub.style.cssText = 'font-size:11px;color:#cbd5e1;';
      sub.textContent = subText;

      card.appendChild(lbl);
      card.appendChild(val);
      card.appendChild(sub);
      return card;
    };

    const buildProgressSection = (sectionTitle, items, totalCount) => {
      const box = document.createElement('div');
      box.style.cssText = [
        'background:#1e293b',
        'border:1px solid #334155',
        'border-radius:8px',
        'padding:12px',
      ].join(';');

      const heading = document.createElement('div');
      heading.style.cssText =
        'font-size:12px;font-weight:700;color:#38bdf8;margin-bottom:8px;';
      heading.textContent = sectionTitle;
      box.appendChild(heading);

      items.forEach((item) => {
        const pct =
          totalCount > 0 ? Math.round((item.count / totalCount) * 100) : 0;

        const row = document.createElement('div');
        row.style.cssText = 'margin-bottom:7px;';

        const top = document.createElement('div');
        top.style.cssText =
          'display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px;color:#e2e8f0;';

        const nameSpan = document.createElement('span');
        nameSpan.textContent = item.label;

        const numSpan = document.createElement('span');
        numSpan.style.fontWeight = '700';
        numSpan.textContent = item.count + ' (' + pct + '%)';

        top.appendChild(nameSpan);
        top.appendChild(numSpan);

        const track = document.createElement('div');
        track.style.cssText =
          'width:100%;height:7px;background:#0f172a;border-radius:999px;overflow:hidden;';

        const fill = document.createElement('div');
        fill.style.cssText =
          'height:100%;width:' +
          pct +
          '%;background:' +
          item.color +
          ';border-radius:999px;transition:width 0.25s ease;';

        track.appendChild(fill);
        row.appendChild(top);
        row.appendChild(track);
        box.appendChild(row);
      });

      return box;
    };

    async function loadAndRenderMetrics() {
      const active = getActiveSession();
      if (!active || (active.role !== 'ADMIN' && active.role !== 'AGENTE')) {
        hidePanel();
        return;
      }


      // [v2.5] Solo muestra mensaje de carga la primera vez; en reaperturas mantiene el panel visible al instante
      if (!lastMetricsData) {
        panel.innerHTML = '';
        const loadingMsg = document.createElement('div');
        loadingMsg.style.cssText = 'color:#94a3b8;font-size:12px;';
        loadingMsg.textContent =
          '⏳ Cargando métricas en vivo desde /api/tasks/metrics...';
        panel.appendChild(loadingMsg);
      }

      try {
        const res = await originalFetch('/api/tasks/metrics', {
          headers: { Authorization: 'Bearer ' + active.token },
        });

        if (!res.ok) {
          panel.innerHTML = '';
          const errMsg = document.createElement('div');
          errMsg.style.cssText = 'color:#f87171;font-size:12px;font-weight:600;';
          errMsg.textContent = '⚠️ No se pudieron obtener las métricas (HTTP ' + res.status + ').';
          panel.appendChild(errMsg);
          return;
        }

        const data = await res.json();
        // [v2.5] Guarda instantánea en memoria para reaperturas sin espera
        lastMetricsData = data;
        const total = Number(data.totalTickets || 0);
        const tech = data.technicalSupport || null;
        const internal = data.internalCoordination || null;

        panel.innerHTML = '';

        // Cabecera del Dashboard KPI
        const header = document.createElement('div');
        header.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid #334155;';

        const titleWrap = document.createElement('div');
        titleWrap.style.cssText = 'font-size:14px;font-weight:800;color:#f8fafc;';
        titleWrap.textContent = '📊 Dashboard Ejecutivo KPI · Help Desk en Vivo';

        const actionsWrap = document.createElement('div');
        actionsWrap.style.cssText = 'display:flex;align-items:center;gap:8px;';

        const updatedBadge = document.createElement('span');
        updatedBadge.style.cssText = 'font-size:11px;color:#94a3b8;';
        updatedBadge.textContent =
          'Actualizado: ' +
          new Date().toLocaleTimeString('es-PE', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });

        const refreshBtn = document.createElement('button');
        refreshBtn.type = 'button';
        refreshBtn.textContent = '🔄 Actualizar';
        refreshBtn.style.cssText =
          'background:#1e293b;color:#38bdf8;border:1px solid #38bdf8;border-radius:5px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;';
        refreshBtn.addEventListener('click', loadAndRenderMetrics);

        actionsWrap.appendChild(updatedBadge);
        actionsWrap.appendChild(refreshBtn);
        header.appendChild(titleWrap);
        header.appendChild(actionsWrap);
        panel.appendChild(header);

        // 1. Grid de 4 Tarjetas KPI principales
        const cardsGrid = document.createElement('div');
        cardsGrid.style.cssText =
          'display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:12px;';

        const techSub = tech
          ? 'Técnico: ' + tech.totalTickets + ' · Interno: ' + (internal ? internal.totalTickets : 0)
          : 'Tickets registrados en sistema';

        cardsGrid.appendChild(
          buildKpiCard('Total de Tickets', String(total), techSub, '#38bdf8'),
        );
        cardsGrid.appendChild(
          buildKpiCard(
            'Tiempo Promedio SLA',
            Number(data.avgResolutionHours || 0).toFixed(2) + ' h',
            'Resolución soporte técnico',
            '#f59e0b',
          ),
        );
        cardsGrid.appendChild(
          buildKpiCard(
            'Calificación CSAT',
            Number(data.averageRating || 0).toFixed(2) + ' / 5.00 ⭐',
            'Satisfacción promedio atención',
            '#10b981',
          ),
        );
        cardsGrid.appendChild(
          buildKpiCard(
            'Tickets Calificados',
            String(Number(data.ratedTicketsCount || 0)),
            'Encuestas CSAT completadas',
            '#a855f7',
          ),
        );

        panel.appendChild(cardsGrid);

        // 2. Grid de Barras: Estado, Prioridad y Categorías (con color hexadecimal de BD)
        const chartsGrid = document.createElement('div');
        chartsGrid.style.cssText =
          'display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;';

        const byStatus = data.byStatus || {};
        chartsGrid.appendChild(
          buildProgressSection(
            'Distribución por Estado',
            [
              { label: 'ABIERTO', count: Number(byStatus.ABIERTO || 0), color: '#ef4444' },
              { label: 'EN_PROCESO', count: Number(byStatus.EN_PROCESO || 0), color: '#f59e0b' },
              { label: 'RESUELTO', count: Number(byStatus.RESUELTO || 0), color: '#3b82f6' },
              { label: 'CERRADO', count: Number(byStatus.CERRADO || 0), color: '#10b981' },
            ],
            total,
          ),
        );

        const byPriority = data.byPriority || {};
        chartsGrid.appendChild(
          buildProgressSection(
            'Distribución por Prioridad',
            [
              { label: 'URGENTE', count: Number(byPriority.URGENTE || 0), color: '#dc2626' },
              { label: 'ALTA', count: Number(byPriority.ALTA || 0), color: '#ea580c' },
              { label: 'MEDIA', count: Number(byPriority.MEDIA || 0), color: '#2563eb' },
              { label: 'BAJA', count: Number(byPriority.BAJA || 0), color: '#64748b' },
            ],
            total,
          ),
        );

        const categoriesList = Array.isArray(data.byCategory) ? data.byCategory : [];
        chartsGrid.appendChild(
                
          buildProgressSection(
            'Desglose por Categoría (Color BD)',
            categoriesList.map((cat) => ({
              label: String(cat.name || 'Sin categoría'),
              count: Number(cat.count || 0),
              color: sanitizeHexColor(cat.color),
            })),
            total,
          ),
        );

        panel.appendChild(chartsGrid);
      } catch {
        panel.innerHTML = '';
        const netErr = document.createElement('div');
        netErr.style.cssText = 'color:#f87171;font-size:12px;';
        netErr.textContent = '⚠️ Error de red al consultar /api/tasks/metrics.';
        panel.appendChild(netErr);
      }
    }

    toggleBtn.addEventListener('click', () => {
      switch (isOpen) {
        case true:
          hidePanel();
          break;
        default:
          isOpen = true;
          panel.style.display = 'block';
          toggleBtn.textContent = '✖ Cerrar Resumen';
          toggleBtn.style.background = '#334155';
          void loadAndRenderMetrics();
          break;
      }
    });

    // v2.3 · Auto-refresco cada 30 segundos únicamente mientras el panel KPI esté abierto
    setInterval(() => {
      switch (true) {
        case !swaggerUxEnabled || !isOpen:
          break;
        default:
          void loadAndRenderMetrics();
          break;
      }
    }, 30_000);

    return { hide: hidePanel };
  }









  // [BLOQUE UI-C] Modal de Gestión Integral de Comunicados (Emitir con Plazo, Editar/Reiniciar, Cerrar con Acta y Analítica)
  function mountBroadcastModal(triggerBtn) {
    let overlay = document.getElementById('helpdesk-broadcast-modal');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'helpdesk-broadcast-modal';
      overlay.style.cssText = [
        'display:none',
        'position:fixed',
        'inset:0',
        'z-index:10050',
        'background:rgba(2,6,23,0.78)',
        'align-items:center',
        'justify-content:center',
        'padding:16px',
        'font-family:system-ui,-apple-system,sans-serif',
      ].join(';');
      document.body.appendChild(overlay);
    }

    const hideModal = () => {
      overlay.style.display = 'none';
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) hideModal();
    });

    async function renderModalContent() {
      const active = getActiveSession();
      if (!active || (active.role !== 'ADMIN' && active.role !== 'AGENTE')) {
        hideModal();
        return;
      }

      overlay.innerHTML = '';


      const box = document.createElement('div');
      box.style.cssText = [
        'position:fixed',
        'width:580px',
        'max-width:96vw',
        'max-height:90vh',
        'overflow-y:auto',
        'background:#0f172a',
        'color:#f8fafc',
        'border:1px solid #334155',
        'border-top:4px solid #7c3aed',
        'border-radius:12px',
        'padding:18px 20px',
        'box-shadow:0 20px 45px rgba(0,0,0,0.6)',
      ].join(';');

      
      const head = document.createElement('div');
      head.title = 'Arrastra desde aquí para mover esta ventana';
      head.style.cssText =
        'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid #334155;cursor:grab;user-select:none;';

      // v2.4.1 · Permite arrastrar libremente el modal desde su barra de título y al volver a abrirlo siempre inicia centrado
      const dragAbort = new AbortController();
      let draggingBox = false;
      let startX = 0;
      let startY = 0;

      head.addEventListener('mousedown', (e) => {
        if (e.target.closest('button')) return;
        draggingBox = true;
        const rect = box.getBoundingClientRect();
        box.style.left = rect.left + 'px';
        box.style.top = rect.top + 'px';
        box.style.margin = '0';
        startX = e.clientX - rect.left;
        startY = e.clientY - rect.top;
        head.style.cursor = 'grabbing';
      });

      window.addEventListener(
        'mousemove',
        (e) => {
          if (!draggingBox) return;
          const maxLeft = Math.max(8, window.innerWidth - box.offsetWidth - 8);
          const maxTop = Math.max(8, window.innerHeight - box.offsetHeight - 8);
          box.style.left = Math.min(maxLeft, Math.max(8, e.clientX - startX)) + 'px';
          box.style.top = Math.min(maxTop, Math.max(8, e.clientY - startY)) + 'px';
        },
        { signal: dragAbort.signal },
      );

      window.addEventListener(
        'mouseup',
        () => {
          if (!draggingBox) return;
          draggingBox = false;
          head.style.cursor = 'grab';
        },
        { signal: dragAbort.signal },
      );

      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'font-size:15px;font-weight:800;color:#f8fafc;';
      titleEl.textContent = '📢 Centro de Comunicados Masivos, Actas y Analítica';

      const closeX = document.createElement('button');
      closeX.type = 'button';
      closeX.textContent = '✖';
      closeX.style.cssText =
        'background:transparent;color:#94a3b8;border:none;font-size:16px;cursor:pointer;';
      closeX.addEventListener('click', () => {
        dragAbort.abort();
        hideModal();
      });


      head.appendChild(titleEl);
      head.appendChild(closeX);
      box.appendChild(head);

      // Sub-bloque 1: Emitir Nuevo Comunicado
      const newSection = document.createElement('div');
      newSection.style.cssText =
        'background:#1e293b;border:1px solid #334155;border-radius:8px;padding:12px;margin-bottom:12px;';

      const sec1Title = document.createElement('div');
      sec1Title.style.cssText =
        'font-size:12px;font-weight:700;color:#a78bfa;margin-bottom:8px;';
      sec1Title.textContent = '1. Emitir Nuevo Comunicado (crea ticket antecedente)';
      newSection.appendChild(sec1Title);

      const selectorsRow = document.createElement('div');
      selectorsRow.style.cssText =
        'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;';

      const roleSel = document.createElement('select');
      roleSel.style.cssText =
        'width:100%;background:#0f172a;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:6px 8px;font-size:12px;';
      [
        { v: 'ALL', l: '👥 Todo el personal (ALL)' },
        { v: 'AGENTE', l: '🛠️ Solo Agentes (AGENTE)' },
        { v: 'EMPLEADO', l: '📋 Solo Colaboradores (EMPLEADO)' },
      ].forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o.v;
        opt.textContent = o.l;
        roleSel.appendChild(opt);
      });

      const deadlineSel = document.createElement('select');
      deadlineSel.style.cssText =
        'width:100%;background:#0f172a;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:6px 8px;font-size:12px;';
      [
        { v: '', l: '⏱️ Sin límite (cierre manual)' },
        { v: '2', l: '⏱️ Cierre auto en 2 min (test)' },
        { v: '15', l: '⏱️ Cierre auto en 15 minutos' },
        { v: '30', l: '⏱️ Cierre auto en 30 minutos' },
        { v: '60', l: '⏱️ Cierre auto en 1 hora' },
        { v: '180', l: '⏱️ Cierre auto en 3 horas' },
      ].forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o.v;
        opt.textContent = o.l;
        deadlineSel.appendChild(opt);
      });

      selectorsRow.appendChild(roleSel);
      selectorsRow.appendChild(deadlineSel);










      
      

      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.placeholder =
        'Asunto (ej. Reunión general 11:00 AM · Atención hasta 10:45 AM)';
      titleInput.style.cssText =
        'width:100%;box-sizing:border-box;margin-bottom:8px;background:#0f172a;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:7px 10px;font-size:12px;';

      const msgInput = document.createElement('textarea');
      msgInput.rows = 3;
      msgInput.placeholder =
        'Mensaje detallado (ej. Hoy reunión 11am, atención al público hasta 10:45am, reprogramar pendientes al volver 3pm)...';
      msgInput.style.cssText =
        'width:100%;box-sizing:border-box;margin-bottom:8px;background:#0f172a;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:7px 10px;font-size:12px;resize:vertical;';

      const feedback = document.createElement('div');
      feedback.style.cssText = 'font-size:11px;margin-bottom:8px;min-height:16px;';

      const sendBtn = document.createElement('button');
      sendBtn.type = 'button';
      sendBtn.textContent = '🚀 Difundir Comunicado Ahora';
      sendBtn.style.cssText =
        'background:#7c3aed;color:#fff;border:none;border-radius:6px;padding:7px 14px;font-size:12px;font-weight:700;cursor:pointer;';

      sendBtn.addEventListener('click', async () => {
        if (titleInput.value.trim().length < 4 || msgInput.value.trim().length < 5) {
          feedback.style.color = '#f87171';
          feedback.textContent = '⚠️ Completa título (mín. 4 caracteres) y mensaje.';
          return;
        }
        sendBtn.disabled = true;
        sendBtn.textContent = '⏳ Enviando...';
        try {
          const payloadBody = {
            targetRole: roleSel.value,
            title: titleInput.value.trim(),
            message: msgInput.value.trim(),
          };
          if (deadlineSel.value) {
            payloadBody.expiresInMinutes = Number(deadlineSel.value);
          }

          //const res = await originalFetch('/api/notifications/broadcast', {
          const res = await window.fetch('/api/notifications/broadcast', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + active.token,
            },
            body: JSON.stringify(payloadBody),
          });
          const data = await res.json();
          if (res.ok) {
            feedback.style.color = '#34d399';
            feedback.textContent =
              '✅ ' +
              data.message +
              (data.antecedentTicket ? ' · Ticket: ' + data.antecedentTicket.code : '');
            titleInput.value = '';
            msgInput.value = '';
            void loadActiveBroadcastsList(active, activeListWrap, feedback);
            void loadBroadcastAnalytics(active, metricsWrap);
          } else {
            feedback.style.color = '#f87171';
            feedback.textContent = '⚠️ ' + (data.message || 'Error al difundir.');
          }
        } catch {
          feedback.style.color = '#f87171';
          feedback.textContent = '⚠️ Error de conexión.';
        } finally {
          sendBtn.disabled = false;
          sendBtn.textContent = '🚀 Difundir Comunicado Ahora';
        }
      });

      newSection.appendChild(selectorsRow);
      newSection.appendChild(titleInput);
      newSection.appendChild(msgInput);
      newSection.appendChild(feedback);
      newSection.appendChild(sendBtn);
      box.appendChild(newSection);

      // Sub-bloque 2: Comunicados Activos
      const activeSection = document.createElement('div');
      activeSection.style.cssText =
        'background:#1e293b;border:1px solid #334155;border-radius:8px;padding:12px;margin-bottom:12px;';

      const sec2Title = document.createElement('div');
      sec2Title.style.cssText =
        'font-size:12px;font-weight:700;color:#38bdf8;margin-bottom:8px;';
      sec2Title.textContent =
        '2. Comunicados Activos (Editar/Resetear lectura o Cerrar Manualmente)';
      activeSection.appendChild(sec2Title);

      const activeListWrap = document.createElement('div');
      activeSection.appendChild(activeListWrap);
      box.appendChild(activeSection);

      // Sub-bloque 3: Analítica Emisor y Receptor
      const metricsSection = document.createElement('div');
      metricsSection.style.cssText =
        'background:#1e293b;border:1px solid #334155;border-radius:8px;padding:12px;';

      const sec3Title = document.createElement('div');
      sec3Title.style.cssText =
        'font-size:12px;font-weight:700;color:#34d399;margin-bottom:8px;';
      sec3Title.textContent = '3. Analítica de Lectura · Emisor y Receptor';
      metricsSection.appendChild(sec3Title);

      const metricsWrap = document.createElement('div');
      metricsWrap.style.cssText = 'font-size:11px;color:#cbd5e1;';
      metricsSection.appendChild(metricsWrap);
      box.appendChild(metricsSection);


      

      // [v2.5] Sub-bloque 4 (Solo ADMIN): Evaluación Direccional (ADMIN->AGENTE, ADMIN->EMPLEADO, AGENTE->EMPLEADO) + PDF
      if (active.role === 'ADMIN') {
        const auditSection = document.createElement('div');
        auditSection.style.cssText =
          'background:#1e293b;border:1px solid #475569;border-left:4px solid #f59e0b;border-radius:8px;padding:12px;margin-top:12px;';

        const sec4Head = document.createElement('div');
        sec4Head.style.cssText =
          'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;';

        const sec4Title = document.createElement('div');
        sec4Title.style.cssText = 'font-size:12px;font-weight:700;color:#fbbf24;';
        sec4Title.textContent =
          '4. [ADMIN] Efectividad por Grupos (ADMIN / AGENTE / EMPLEADO) y Correctivos';

        const pdfBtn = document.createElement('button');
        pdfBtn.type = 'button';
        pdfBtn.textContent = '📄 Descargar Informe PDF';
        pdfBtn.style.cssText =
          'background:#dc2626;color:#fff;border:none;border-radius:5px;padding:4px 10px;font-size:11px;font-weight:700;cursor:pointer;';

        sec4Head.appendChild(sec4Title);
        sec4Head.appendChild(pdfBtn);
        auditSection.appendChild(sec4Head);

        const auditBody = document.createElement('div');
        auditBody.style.cssText = 'font-size:11px;color:#e2e8f0;line-height:1.5;';
        auditBody.textContent = 'Evaluando efectividad entre grupos...';
        auditSection.appendChild(auditBody);
        box.appendChild(auditSection);

        void loadAdminInternalAudit(active, auditBody, pdfBtn);
      }


      overlay.appendChild(box);
      overlay.style.display = 'flex';

      void loadActiveBroadcastsList(active, activeListWrap, feedback);
      void loadBroadcastAnalytics(active, metricsWrap);
    }

    async function loadBroadcastAnalytics(active, container) {
      container.innerHTML = '';
      const loading = document.createElement('div');
      loading.style.color = '#94a3b8';
      loading.textContent = 'Cargando métricas Emisor / Receptor...';
      container.appendChild(loading);

      try {
        const res = await window.fetch('/api/notifications/broadcast/metrics');
        if (!res.ok) return;

        const m = await res.json();
        container.innerHTML = '';

        const sumLine = document.createElement('div');
        sumLine.style.cssText = 'font-weight:700;color:#f8fafc;margin-bottom:6px;';
        sumLine.textContent =
          'Emitidos: ' +
          m.summary.totalBroadcasts +
          ' · Abiertos: ' +
          m.summary.openBroadcasts +
          ' · Cierre Manual: ' +
          m.summary.closedManualBroadcasts +
          ' · Cierre Auto: ' +
          m.summary.closedAutoBroadcasts +
          ' · Lectura Global: ' +
          m.summary.overallReadPercentage +
          '%';
        container.appendChild(sumLine);

        if (Array.isArray(m.bySender) && m.bySender.length > 0) {
          const sHead = document.createElement('div');
          sHead.style.cssText = 'color:#a78bfa;font-weight:700;margin-top:4px;';
          sHead.textContent = 'Emisores:';
          container.appendChild(sHead);

          m.bySender.forEach((s) => {
            const row = document.createElement('div');
            row.textContent =
              '• ' +
              s.name +
              ' (' +
              s.role +
              '): ' +
              s.issuedCount +
              ' emitido(s) · ' +
              s.readRatePercentage +
              '% leído (Manual: ' +
              s.closedManualCount +
              ', Auto: ' +
              s.closedAutoCount +
              ')';
            container.appendChild(row);
          });
        }

        if (Array.isArray(m.byReceiver) && m.byReceiver.length > 0) {
          const rHead = document.createElement('div');
          rHead.style.cssText = 'color:#38bdf8;font-weight:700;margin-top:6px;';
          rHead.textContent = 'Receptores (Cumplimiento):';
          container.appendChild(rHead);

          m.byReceiver.forEach((r) => {
            const row = document.createElement('div');
            row.textContent =
              '• ' +
              r.name +
              ' (' +
              r.role +
              '): ' +
              r.confirmedCount +
              '/' +
              r.receivedCount +
              ' confirmados (' +
              r.compliancePercentage +
              '%)';
            container.appendChild(row);
          });
        }
      } catch {}
    }
      









    // [v2.5] Renderiza en pantalla la matriz ADMIN->AGENTE, ADMIN->EMPLEADO, AGENTE->EMPLEADO + correctivos y habilita exportación PDF
    async function loadAdminInternalAudit(active, container, pdfBtn) {
      try {
        const res = await window.fetch('/api/notifications/internal-audit');
        if (!res.ok) {
          container.textContent = 'No se pudo cargar la evaluación de comunicación interna.';
          return;
        }
        const audit = await res.json();
        const f = audit.flows || {};

        container.innerHTML = '';


        // [v2.5] 1. Resumen por flujo direccional (con filtro defensivo)
        // [v2.7.0 · UPDATE] Añade flujo ascendente EMPLEADO -> ADMIN/AGENTE a la matriz y PDF
        const flowsList = [
          f.ADMIN_TO_AGENTE,
          f.ADMIN_TO_EMPLEADO,
          f.AGENTE_TO_EMPLEADO,
          f.EMPLEADO_TO_SOPORTE,
          f.OTROS_SISTEMA,
        ].filter(Boolean);


        flowsList.forEach((item) => {
          const row = document.createElement('div');
          row.style.cssText =
            'display:flex;justify-content:space-between;background:#0f172a;padding:5px 8px;border-radius:5px;margin-bottom:4px;border:1px solid #334155;';
          const lbl = document.createElement('span');
          lbl.textContent = item.label;
          const val = document.createElement('span');
          val.style.cssText =
            'font-weight:700;color:' +
            (item.readRate >= 80 ? '#34d399' : item.readRate >= 65 ? '#fbbf24' : '#f87171') +
            ';white-space:nowrap;margin-left:8px;';
          val.textContent = item.read + '/' + item.total + ' (' + item.readRate + '%)';
          row.appendChild(lbl);
          row.appendChild(val);
          container.appendChild(row);
        });

        // [v2.5] 2. Usuarios con mayor rezago de lectura
        if (Array.isArray(audit.topLaggingUsers) && audit.topLaggingUsers.length > 0) {
          const lagBox = document.createElement('div');
          lagBox.style.cssText = 'margin-top:6px;color:#fca5a5;';
          lagBox.textContent =
            '⚠️ Mayor rezago de confirmación: ' +
            audit.topLaggingUsers
              .map((u) => u.name + ' (' + u.role + ': ' + u.unreadCount + ' sin leer)')
              .join(' · ');
          container.appendChild(lagBox);
        }

        // [v2.5] 3. Correctivos y recomendaciones accionables para ADMIN
        const corrHeader = document.createElement('div');
        corrHeader.style.cssText = 'font-weight:700;color:#38bdf8;margin-top:8px;margin-bottom:4px;';
        corrHeader.textContent = 'Correctivos y Acciones de Mejora Sugeridas:';
        container.appendChild(corrHeader);

        (audit.correctives || []).forEach((c) => {
          const cItem = document.createElement('div');
          cItem.style.cssText =
            'background:#0f172a;border-left:3px solid ' +
            (c.severity === 'ALTA' ? '#ef4444' : c.severity === 'MEDIA' ? '#f59e0b' : '#10b981') +
            ';padding:5px 8px;border-radius:4px;margin-bottom:4px;';
          cItem.textContent =
            '[' + c.channel + ' · ' + c.severity + '] ' + c.finding + ' ➔ ' + c.action;
          container.appendChild(cItem);
        });





        // [v2.5] 4. Botón PDF en proceso aislado (Blob + noopener) para nunca bloquear la pestaña de Swagger
        pdfBtn.onclick = () => {
          const esc = (s) =>
            String(s ?? '')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
          const dateStr = new Date(audit.generatedAt || Date.now()).toLocaleString(
            'es-PE',
          );

          const flowRows = flowsList
            .map(
              (fl) =>
                '<tr><td>' +
                esc(fl.label) +
                '</td><td>' +
                fl.total +
                '</td><td>' +
                fl.read +
                '</td><td>' +
                fl.unread +
                '</td><td><strong>' +
                fl.readRate +
                '%</strong></td></tr>',
            )
            .join('');

          const lagRows =
            audit.topLaggingUsers && audit.topLaggingUsers.length > 0
              ? audit.topLaggingUsers
                  .map(
                    (u) =>
                      '<li>' +
                      esc(u.name) +
                      ' (' +
                      esc(u.role) +
                      '): <strong>' +
                      u.unreadCount +
                      '</strong> notificación(es) pendiente(s)</li>',
                  )
                  .join('')
              : '<li>Sin usuarios con acumulación crítica de alertas pendientes.</li>';

          const corrRows = (audit.correctives || [])
            .map(
              (c) =>
                '<li><strong>[' +
                esc(c.channel) +
                ' · Prioridad ' +
                esc(c.severity) +
                ']</strong> ' +
                esc(c.finding) +
                '<br><em>Correctivo recomendado:</em> ' +
                esc(c.action) +
                '</li>',
            )
            .join('');

          const htmlContent =
            '<!doctype html><html><head><meta charset="utf-8"><title>Evaluación Comunicación Interna - Help Desk v2.5</title>' +
            '<style>@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}.toolbar{display:none !important;}}' +
            'body{font-family:system-ui,sans-serif;padding:28px 32px;color:#0f172a;line-height:1.5;}' +
            '.toolbar{display:flex;justify-content:flex-end;gap:10px;margin-bottom:16px;padding-bottom:10px;border-bottom:1px solid #cbd5e1;}' +
            '.btn-print{background:#0284c7;color:#fff;border:none;border-radius:6px;padding:7px 14px;font-weight:700;cursor:pointer;}' +
            '.btn-close{background:#475569;color:#fff;border:none;border-radius:6px;padding:7px 14px;font-weight:700;cursor:pointer;}' +
            'h1{font-size:19px;border-bottom:2px solid #0284c7;padding-bottom:8px;margin-bottom:6px;}' +
            'h2{font-size:14px;color:#0369a1;margin-top:20px;margin-bottom:8px;}' +
            '.meta{font-size:12px;color:#475569;margin-bottom:18px;}' +
            'table{width:100%;border-collapse:collapse;font-size:12px;}' +
            'th,td{border:1px solid #cbd5e1;padding:7px 9px;text-align:left;}th{background:#f1f5f9;}' +
            '.box{background:#f8fafc;border-left:4px solid #f59e0b;padding:10px 14px;margin-top:10px;font-size:12px;}</style></head><body>' +
            '<div class="toolbar">' +
            '<button class="btn-print" onclick="window.print()">🖨️ Imprimir / Guardar PDF</button>' +
            '<button class="btn-close" onclick="window.close()">✖ Cerrar vista previa</button>' +
            '</div>' +
            '<h1>Informe Ejecutivo · Evaluación de Comunicación y Respuesta por Grupos</h1>' +
            '<div class="meta">Help Desk Interno API v2.5 · Generado por: ' +
            esc(active.email) +
            ' · Fecha: ' +
            esc(dateStr) +
            ' · Efectividad global: <strong>' +
            (audit.summary?.globalReadRate ?? 0) +
            '%</strong> (' +
            (audit.summary?.totalRead ?? 0) +
            '/' +
            (audit.summary?.totalNotifications ?? 0) +
            ')</div>' +
            '<h2>1. Matriz de Efectividad por Canal Direccional</h2>' +
            '<table><tr><th>Flujo de Comunicación</th><th>Enviadas</th><th>Leídas</th><th>Pendientes</th><th>Efectividad</th></tr>' +
            flowRows +
            '</table>' +
            '<h2>2. Detalle de Usuarios con Mayor Rezago de Confirmación</h2>' +
            '<ul>' +
            lagRows +
            '</ul>' +
            '<h2>3. Plan de Correctivos y Mejoras Sugeridas (Nivel Administración)</h2>' +
            '<div class="box"><ul>' +
            corrRows +
            '</ul></div>' +
            '</body></html>';

          const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
          const blobUrl = URL.createObjectURL(blob);
          const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
          if (!win) {
            URL.revokeObjectURL(blobUrl);
            window.alert(
              'Habilita las ventanas emergentes (pop-ups) en tu navegador para generar el informe PDF.',
            );
            return;
          }
          setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
        };


      } catch {
        container.textContent = 'Error de conexión al evaluar comunicación interna.';
      }
    }






        
      
    

    async function loadActiveBroadcastsList(active, container, feedbackEl) {
      container.innerHTML = '';
      const loading = document.createElement('div');
      loading.style.cssText = 'font-size:11px;color:#94a3b8;';
      loading.textContent = 'Cargando comunicados abiertos...';
      container.appendChild(loading);

      try {
        const res = await window.fetch('/api/tasks?status=EN_PROCESO&limit=30');
        if (!res.ok) return;

        const payload = await res.json();
        const broadcasts = (Array.isArray(payload.data) ? payload.data : []).filter(
          (t) => typeof t.title === 'string' && t.title.startsWith('[COMUNICADO'),
        );

        container.innerHTML = '';
        if (broadcasts.length === 0) {
          const empty = document.createElement('div');
          empty.style.cssText = 'font-size:11px;color:#94a3b8;';
          empty.textContent = 'No hay comunicados abiertos pendientes de cierre.';
          container.appendChild(empty);
          return;
        }

        broadcasts.forEach((b) => {
          const card = document.createElement('div');
          card.style.cssText =
            'background:#0f172a;border:1px solid #334155;border-radius:6px;padding:8px 10px;margin-bottom:8px;';

          const header = document.createElement('div');
          header.style.cssText =
            'font-size:12px;font-weight:700;color:#fde68a;margin-bottom:4px;';
          header.textContent = b.code + ' · ' + b.title;

          const parts = (b.description || '').split('\\n\\n---\\n');
          const bodyPreview = document.createElement('div');
          bodyPreview.style.cssText =
            'font-size:11px;color:#cbd5e1;margin-bottom:4px;white-space:pre-line;';
          bodyPreview.textContent = parts[0] || '';

          const metaPreview = document.createElement('div');
          metaPreview.style.cssText =
            'font-size:10px;color:#94a3b8;margin-bottom:8px;';
          metaPreview.textContent = parts[1] || '';

          const btnRow = document.createElement('div');
          btnRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';

          const editResetBtn = document.createElement('button');
          editResetBtn.type = 'button';
          editResetBtn.textContent = '🔄 Editar y Reiniciar Lectura';
          editResetBtn.style.cssText =
            'background:#d97706;color:#fff;border:none;border-radius:5px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;';
          editResetBtn.addEventListener('click', async () => {
            const newMsg = window.prompt(
              'Ingresa el nuevo mensaje actualizado (reiniciará la alerta de lectura para todo el personal):',
              bodyPreview.textContent,
            );
            if (!newMsg || newMsg.trim().length < 5) return;
              editResetBtn.disabled = true;

              const r = await window.fetch(
                '/api/notifications/broadcast/' + encodeURIComponent(b.id),
                {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ message: newMsg.trim() }),
              },
            );

            const d = await r.json();
            feedbackEl.style.color = r.ok ? '#34d399' : '#f87171';
            feedbackEl.textContent = (r.ok ? '✅ ' : '⚠️ ') + (d.message || '');
            void loadActiveBroadcastsList(active, container, feedbackEl);
          });

          const closeActaBtn = document.createElement('button');
          closeActaBtn.type = 'button';
          closeActaBtn.textContent = '📋 Cerrar Manualmente y Generar Acta';
          closeActaBtn.style.cssText =
            'background:#059669;color:#fff;border:none;border-radius:5px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;';
          closeActaBtn.addEventListener('click', async () => {
            const note = window.prompt(
              'Nota final opcional para el Acta de Cierre Manual:',
              'Reunión finalizada. Se reanuda atención normal.',
            );
            if (note === null) return;
            closeActaBtn.disabled = true;

            const r = await window.fetch(
              '/api/notifications/broadcast/' + encodeURIComponent(b.id) + '/close',
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ closingNote: note }),
              },
            );

            const d = await r.json();
            feedbackEl.style.color = r.ok ? '#34d399' : '#f87171';
            feedbackEl.textContent = (r.ok ? '✅ ' : '⚠️ ') + (d.message || '');
            void loadActiveBroadcastsList(active, container, feedbackEl);
          });

          btnRow.appendChild(editResetBtn);
          btnRow.appendChild(closeActaBtn);
          card.appendChild(header);
          card.appendChild(bodyPreview);
          if (metaPreview.textContent) card.appendChild(metaPreview);
          card.appendChild(btnRow);
          container.appendChild(card);
        });
      } catch {}
    }

    triggerBtn.addEventListener('click', () => {
      void renderModalContent();
    });

    return { hide: hideModal };
  }




  
  // [v2.6 · NEW] Modal emergente para ADMIN (Mantenimiento / Cierre de Registro) + Banner público de estado
  function mountAccessControlModal(triggerBtn) {
    let overlay = document.getElementById('helpdesk-access-modal');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'helpdesk-access-modal';
      overlay.style.cssText = [
        'display:none',
        'position:fixed',
        'inset:0',
        'z-index:10060',
        'background:rgba(2,6,23,0.78)',
        'align-items:center',
        'justify-content:center',
        'padding:16px',
        'font-family:system-ui,-apple-system,sans-serif',
      ].join(';');
      document.body.appendChild(overlay);
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.style.display = 'none';
      });
    }

    async function refreshPublicMaintenanceBanner() {
      try {
        const res = await originalFetch('/api/system/access-control');
        if (!res.ok) return;
        const state = await res.json();

        const btn = document.getElementById('helpdesk-maintenance-btn');
        if (btn) {
          const anyClosed = Boolean(
            state.maintenanceMode || state.registrationClosed,
          );
          btn.style.background = anyClosed ? '#dc2626' : '#b45309';
          btn.textContent = anyClosed
            ? '🔒 Restricción Activa'
            : '🛡️ Control Acceso';
        }

        let banner = document.getElementById('helpdesk-maintenance-banner');
        if (state.maintenanceMode || state.registrationClosed) {
          if (!banner) {
            banner = document.createElement('div');
            banner.id = 'helpdesk-maintenance-banner';
            banner.className = 'wrapper';
            banner.style.cssText = [
              'margin:8px auto',
              'padding:10px 14px',
              'background:#450a0a',
              'color:#fecaca',
              'border:1px solid #ef4444',
              'border-left:5px solid #dc2626',
              'border-radius:8px',
              'font-size:12px',
              'font-weight:600',
            ].join(';');
            const searchWrap = document.getElementById(
              'helpdesk-quick-search-wrap',
            );
            if (searchWrap && searchWrap.parentElement) {
              searchWrap.parentElement.insertBefore(banner, searchWrap);
            }
          }
          const tags = [];
          if (state.maintenanceMode) {
            tags.push(
              '⛔ ACCESOS CERRADOS POR MANTENIMIENTO / AUDITORÍA (Solo ADMIN habilitado)',
            );
          }
          if (state.registrationClosed) {
            tags.push('🚫 REGISTRO DE NUEVOS USUARIOS CERRADO');
          }
          banner.style.display = 'block';
          banner.textContent =
            tags.join(' · ') +
            (state.maintenanceMessage ? ' — ' + state.maintenanceMessage : '');
        } else if (banner) {
          banner.style.display = 'none';
        }
      } catch {}
    }

    void refreshPublicMaintenanceBanner();
    setInterval(refreshPublicMaintenanceBanner, 15_000);

    triggerBtn.addEventListener('click', async () => {
      const active = getActiveSession();
      if (!active || active.role !== 'ADMIN') return;

      const res = await originalFetch('/api/system/access-control');
      const current = res.ok
        ? await res.json()
        : {
            maintenanceMode: false,
            registrationClosed: false,
            maintenanceMessage: '',
          };

      overlay.innerHTML = '';
      const card = document.createElement('div');
      card.style.cssText = [
        'width:480px',
        'max-width:95vw',
        'background:#0f172a',
        'color:#f8fafc',
        'border:1px solid #475569',
        'border-top:4px solid #f59e0b',
        'border-radius:12px',
        'padding:18px 20px',
        'box-shadow:0 20px 45px rgba(0,0,0,0.65)',
      ].join(';');

      card.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;border-bottom:1px solid #334155;padding-bottom:8px;">' +
        '<strong style="font-size:15px;">🛡️ Control de Acceso y Mantenimiento (BD)</strong>' +
        '<button id="hd-acc-close" type="button" style="background:transparent;color:#94a3b8;border:none;font-size:16px;cursor:pointer;">✖</button>' +
        '</div>' +
        '<p style="font-size:12px;color:#cbd5e1;margin-bottom:12px;">Configuración guardada en PostgreSQL. <strong>El rol ADMIN nunca queda restringido</strong> y puede volver a ingresar en cualquier momento para revertir estos bloqueos.</p>' +
        '<label style="display:flex;align-items:center;gap:8px;background:#1e293b;padding:10px;border-radius:8px;margin-bottom:8px;cursor:pointer;font-size:12px;">' +
        '<input id="hd-chk-maint" type="checkbox" ' +
        (current.maintenanceMode ? 'checked' : '') +
        ' />' +
        '<span><strong>1. Cerrar accesos por mantenimiento / auditoría</strong><br><small style="color:#94a3b8;">Bloquea login, refresh y sesiones activas de AGENTE y EMPLEADO.</small></span>' +
        '</label>' +
        '<label style="display:flex;align-items:center;gap:8px;background:#1e293b;padding:10px;border-radius:8px;margin-bottom:10px;cursor:pointer;font-size:12px;">' +
        '<input id="hd-chk-reg" type="checkbox" ' +
        (current.registrationClosed ? 'checked' : '') +
        ' />' +
        '<span><strong>2. Cerrar creación de nuevos usuarios</strong><br><small style="color:#94a3b8;">Bloquea el auto-registro público (POST /api/auth/register).</small></span>' +
        '</label>' +
        '<div style="margin-bottom:10px;">' +
        '<div style="font-size:11px;color:#94a3b8;margin-bottom:4px;">Mensaje informativo para usuarios:</div>' +
        '<textarea id="hd-txt-msg" rows="2" style="width:100%;box-sizing:border-box;background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:7px;font-size:12px;"></textarea>' +
        '</div>' +
        '<div id="hd-acc-status" style="font-size:11px;min-height:16px;margin-bottom:10px;"></div>' +
        '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
        '<button id="hd-acc-save" type="button" style="background:#059669;color:#fff;border:none;border-radius:6px;padding:7px 14px;font-size:12px;font-weight:700;cursor:pointer;">💾 Guardar en Base de Datos</button>' +
        '</div>';

      overlay.appendChild(card);
      const txtMsg = card.querySelector('#hd-txt-msg');
      txtMsg.value = current.maintenanceMessage || '';

      card.querySelector('#hd-acc-close').onclick = () => {
        overlay.style.display = 'none';
      };

      card.querySelector('#hd-acc-save').onclick = async () => {
        const statusEl = card.querySelector('#hd-acc-status');
        const saveBtn = card.querySelector('#hd-acc-save');
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳ Guardando...';

        try {
          const patchRes = await window.fetch('/api/system/access-control', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              maintenanceMode: card.querySelector('#hd-chk-maint').checked,
              registrationClosed: card.querySelector('#hd-chk-reg').checked,
              maintenanceMessage: txtMsg.value.trim(),
            }),
          });
          const data = await patchRes.json();
          if (patchRes.ok) {
            statusEl.style.color = '#34d399';
            statusEl.textContent = '✅ ' + data.message;
            await refreshPublicMaintenanceBanner();
          } else {
            statusEl.style.color = '#f87171';
            statusEl.textContent =
              '⚠️ ' + (data.message || 'No se pudo guardar.');
          }
        } catch {
          statusEl.style.color = '#f87171';
          statusEl.textContent = '⚠️ Error de conexión.';
        } finally {
          saveBtn.disabled = false;
          saveBtn.textContent = '💾 Guardar en Base de Datos';
        }
      };

      overlay.style.display = 'flex';
    });

    return {
      hide: () => {
        overlay.style.display = 'none';
      },
    };
  }







  // [v2.6.1 · UX] Cambia el botón Execute a verde ("✓ Ejecutado") hasta que se edite un campo o se pulse Clear
  function resetExecuteButton(opblock) {
    const executeBtn = opblock?.querySelector('.btn.execute.execute-clicked');
    if (!executeBtn) return;
    executeBtn.classList.remove('execute-clicked');
    executeBtn.textContent = executeBtn.dataset.originalLabel || 'Execute';
  }

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const executeBtn = target.closest('.swagger-ui .btn.execute');
    if (executeBtn) {
      if (!executeBtn.dataset.originalLabel) {
        executeBtn.dataset.originalLabel =
          executeBtn.textContent?.trim() || 'Execute';
      }
      executeBtn.classList.add('execute-clicked');
      executeBtn.textContent = '✓ Ejecutado';
      return;
    }

    const clearBtn = target.closest('.swagger-ui .btn-clear');
    if (clearBtn) {
      resetExecuteButton(clearBtn.closest('.opblock'));
    }
  });

  document.addEventListener('input', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const opblock = target?.closest('.swagger-ui .opblock');
    if (opblock) resetExecuteButton(opblock);
  });

  document.addEventListener('change', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const opblock = target?.closest('.swagger-ui .opblock');
    if (opblock) resetExecuteButton(opblock);
  });









  window.addEventListener('load', () => {
    setTimeout(() => {
      syncSwaggerUxFlag();
      setInterval(syncSwaggerUxFlag, 15_000);
      syncSwaggerSectionsVisibility();
      setInterval(syncSwaggerSectionsVisibility, 15_000);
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
