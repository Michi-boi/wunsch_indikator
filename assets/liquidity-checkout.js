(() => {
  'use strict';
  const configElement = document.querySelector('#lsp-checkout-config');
  if (!configElement) return;
  const config = JSON.parse(configElement.textContent);
  const products = config.products;
  if (!products || !Object.keys(products).length) return;
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const hasStripeTest = Object.values(products).some(product => product.localStripeTest?.monthly || product.localStripeTest?.lifetime);
  const test = local && hasStripeTest && new URLSearchParams(location.search).get('zahlungstest') === '1';
  const workers = {
    'liquidity-school-pro': 'liquidity-school-pro-live.michael93koegler.workers.dev',
    'seasonality-scanner-pro': 'seasonality-scanner-pro-live.michael93koegler.workers.dev',
    'seasonality-lite': 'seasonality-lite-live.michael93koegler.workers.dev',
    'fvg-theory': 'fvg-theory-live.michael93koegler.workers.dev',
  };
  let productId = Object.keys(products)[0];
  let product = products[productId];
  let stripe;
  let paypalEnabled = false;
  const dialog = document.querySelector('#lsp-payment-dialog');
  const find = (selector) => document.querySelector(selector);
  let membership = 'monthly';
  let opener;
  let paypalButtons;
  const paypalSdks = new Map();
  let paypalSdkSequence = 0;
  let loadingPayPal = false;
  let generation = 0;
  const safeUrl = (value, hostname, prefix = '/') => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname === hostname && !url.username &&
        !url.password && !url.port && url.pathname.startsWith(prefix) ? url.href : null;
    } catch { return null; }
  };
  const stripeUrl = (value, portal = false) => {
    const url = safeUrl(value, portal ? 'billing.stripe.com' : 'buy.stripe.com', portal ? '/p/login/' : '/');
    if (!url) return null;
    const isTest = new URL(url).pathname.includes(portal ? '/test_' : '/test_');
    return isTest === test ? url : null;
  };
  const status = (text) => { find('[data-lsp-payment-status]').textContent = text; };
  function close() {
    generation++;
    paypalButtons?.close();
    paypalButtons = null;
    dialog.close();
  }
  function open(kind, button) {
    const selected = button.dataset.lspProduct;
    if (!products[selected] || !['monthly', 'lifetime'].includes(kind)) return;
    productId = selected;
    product = products[selected];
    stripe = (test ? product.localStripeTest : product.stripe) || {};
    const stripeEnabled = test || (product.enabled === true && product.stripe.enabled === true);
    paypalEnabled = !test && product.enabled === true && product.paypal.enabled === true;
    membership = kind;
    opener = button;
    generation++;
    paypalButtons?.close();
    paypalButtons = null;
    find('[data-lsp-paypal-buttons]').replaceChildren();
    find('[data-lsp-paypal-monthly]').hidden = true;
    find('#lsp-payment-title').textContent = product.name + ' · Zahlungsart wählen';
    const amount = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(
      (kind === 'monthly' ? product.monthlyAmountMinor : product.lifetimeAmountMinor) / 100);
    find('[data-lsp-price]').textContent = amount + (kind === 'monthly' ? ' / Monat' : ' einmalig');
    find('[data-lsp-description]').textContent = kind === 'monthly'
      ? 'Monatsmitgliedschaft mit automatischem Einzug. Monatlich kündbar; dein Zugang bleibt bis zum bezahlten Ende bestehen.'
      : 'Lifetime-Mitgliedschaft mit einer Einmalzahlung. Kein monatlicher Einzug und keine Kündigung nötig.';
    const link = find('[data-lsp-stripe]');
    const url = stripeEnabled && stripeUrl(stripe[kind]);
    link.removeAttribute('href');
    link.setAttribute('aria-disabled', String(!url));
    link.tabIndex = url ? 0 : -1;
    if (url) link.href = url;
    find('[data-lsp-stripe-status]').textContent = url ? (test ? 'Testzahlung ohne echtes Geld' : 'Jetzt mit Stripe bezahlen') : 'Wird vorbereitet';
    const paypalReady = paypalEnabled && (kind === 'lifetime'
      ? safeUrl(product.paypal.lifetime, 'www.paypal.com', '/ncp/payment/')
      : product.paypal.clientId && product.paypal.planId && safeUrl(product.paypal.worker, workers[productId]));
    find('[data-lsp-paypal]').disabled = !paypalReady;
    find('[data-lsp-paypal-status]').textContent = paypalReady ? 'Jetzt mit PayPal bezahlen' : 'Wird vorbereitet';
    status(test ? 'Stripe-Testmodus: Verwende nur Testdaten. PayPal ist hier noch deaktiviert.'
      : product.enabled !== true ? 'Der Online-Kauf wird gerade vorbereitet. Bis dahin erreichst du uns per E-Mail.'
      : 'Wähle deinen Zahlungsanbieter. Deinen TradingView-Namen gibst du im nächsten Schritt an.');
    dialog.showModal();
  }
  document.querySelectorAll('[data-lsp-buy]').forEach((button) => {
    button.addEventListener('click', () => open(button.dataset.lspBuy, button));
  });
  find('[data-lsp-close]').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => opener?.focus());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
  } });
  find('[data-lsp-manage]')?.addEventListener('click', () => { close(); find('#abo-kuendigen')?.scrollIntoView(); });
  document.querySelectorAll('[data-lsp-portal]').forEach((link) => {
    const value = products[link.dataset.lspPortal];
    const portal = stripeUrl((test ? value?.localStripeTest : value?.stripe)?.portal, true);
    if (!portal) return;
    link.hidden = false;
    link.href = portal;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (test) link.textContent = 'Stripe-Testabo verwalten';
  });
  if (local) {
    const notice = document.createElement('p');
    notice.className = 'lsp-local-test';
    const livePrepared = !test && Object.values(products).some(value => value.enabled === true);
    notice.textContent = test ? 'Lokale Testvorschau · Stripe mit virtuellem Geld. '
      : livePrepared ? 'Lokale Vorschau · Live-Zahlungslinks. Zahlungen auf der veröffentlichten Website abschließen. '
      : 'Lokale Vorschau · echte Käufe sind gesperrt. ';
    const toggle = document.createElement('a');
    const url = new URL(location.href);
    if (test) url.searchParams.delete('zahlungstest');
    else url.searchParams.set('zahlungstest', '1');
    url.hash = 'mitgliedschaft';
    toggle.href = url.href;
    toggle.textContent = test ? 'Testmodus beenden' : 'Stripe-Testmodus öffnen';
    if (hasStripeTest) notice.append(toggle);
    const anchor = find('[data-lsp-availability]') || find('.lsp-checkout-note');
    if (anchor) anchor.after(notice);
    else find('.lsp-checkout')?.append(notice);
  }
  const availability = find('[data-lsp-availability]');
  if (test && availability) availability.textContent = 'Testvorschau: Über Stripe kannst du beide Mitgliedschaften mit virtuellem Geld prüfen.';
  else if (availability && Object.values(products).every(value => value.enabled === true)) availability.hidden = true;

  // Das SDK wird erst nach bewusster Wahl von PayPal geladen.
  function loadPayPal(clientId) {
    if (paypalSdks.has(clientId)) return paypalSdks.get(clientId);
    const namespace = 'wunschPayPal' + paypalSdkSequence++;
    const sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const url = new URL('https://www.paypal.com/sdk/js');
      for (const [key, value] of Object.entries({ 'client-id': clientId,
        components: 'buttons', vault: 'true', intent: 'subscription', currency: 'EUR' })) url.searchParams.set(key, value);
      script.src = url.href;
      script.dataset.namespace = namespace;
      script.onload = () => resolve(window[namespace]);
      script.onerror = () => { paypalSdks.delete(clientId); script.remove(); reject(new Error('PayPal konnte nicht geladen werden. Bitte versuche es erneut.')); };
      document.head.append(script);
    });
    paypalSdks.set(clientId, sdk);
    return sdk;
  }
  find('[data-lsp-paypal]').addEventListener('click', async () => {
    if (!paypalEnabled || loadingPayPal) return;
    const activeProduct = product;
    const activeProductId = productId;
    if (membership === 'lifetime') {
      const url = safeUrl(activeProduct.paypal.lifetime, 'www.paypal.com', '/ncp/payment/');
      if (url) location.assign(url);
      else status('Die Zahlung ist gerade nicht verfügbar. Bitte kontaktiere uns.');
      return;
    }
    find('[data-lsp-paypal-monthly]').hidden = false;
    find('[data-lsp-paypal-name]').focus();
    if (paypalButtons) return;
    const currentGeneration = generation;
    loadingPayPal = true;
    try {
      const sdk = await loadPayPal(activeProduct.paypal.clientId);
      if (!dialog.open || currentGeneration !== generation) return;
      paypalButtons = sdk.Buttons({
        style: { shape: 'rect', color: 'gold', layout: 'vertical', label: 'subscribe' },
        createSubscription: async (_data, actions) => {
          const field = find('[data-lsp-paypal-name]');
          if (!field.reportValidity()) throw new Error('Bitte gib deinen TradingView-Nutzernamen ein.');
          const workerUrl = safeUrl(activeProduct.paypal.worker, workers[activeProductId]);
          if (!workerUrl) throw new Error('Die Zahlung ist gerade nicht verfügbar.');
          const worker = new URL(workerUrl);
          const response = await fetch(new URL('/checkout/paypal/monthly', worker), {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tradingview_username: field.value.trim() }),
          });
          if (!response.ok) throw new Error('Die Zahlung ist noch nicht freigegeben. Bitte kontaktiere uns.');
          const checkout = await response.json();
          if (checkout.mode !== 'live' || checkout.currency !== 'EUR' || checkout.clientId !== activeProduct.paypal.clientId ||
              checkout.planId !== activeProduct.paypal.planId || typeof checkout.customId !== 'string') throw new Error('Die Zahlung konnte nicht vorbereitet werden.');
          return actions.subscription.create({ plan_id: checkout.planId, custom_id: checkout.customId,
            application_context: { shipping_preference: 'NO_SHIPPING', user_action: 'SUBSCRIBE_NOW' } });
        },
        onApprove: () => { status('Danke! Deine Bestellung wird geprüft. Wir schalten dich nach bestätigter Zahlung manuell frei.'); },
        onCancel: () => status('Der Bezahlvorgang wurde abgebrochen.'),
        onError: (error) => status(error instanceof Error ? error.message : 'PayPal ist gerade nicht verfügbar. Bitte versuche es später erneut.'),
      });
      await paypalButtons.render(find('[data-lsp-paypal-buttons]'));
    } catch (error) { if (currentGeneration === generation) status(error.message); }
    finally { loadingPayPal = false; }
  });
  find('[data-lsp-name-form]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const requestedProduct = products[data.get('product')];
    if (!requestedProduct) return;
    const previous = data.get('previous').trim();
    const next = data.get('next').trim();
    const input = form.elements.next;
    input.setCustomValidity(previous.toLowerCase() === next.toLowerCase() ? 'Bitte gib einen anderen neuen Nutzernamen ein.' : '');
    if (!input.reportValidity()) return;
    const body = ['Hallo,', '', `bitte prüft und aktualisiert meinen TradingView-Nutzernamen für ${requestedProduct.name}.`,
      '', `Bisheriger Nutzername: ${previous}`, `Neuer Nutzername: ${next}`,
      `Zahlungsanbieter: ${data.get('provider')}`, `Zahlungs- oder Abonnementnummer: ${data.get('reference').trim() || 'nicht angegeben'}`,
      '', 'Ich sende diese Anfrage möglichst von der E-Mail-Adresse meines Kaufs.', '', 'Vielen Dank!'].join('\n');
    find('[data-lsp-request-text]').value = body;
    find('[data-lsp-request-mail]').href = `mailto:${config.supportEmail}?subject=${encodeURIComponent(requestedProduct.name + ' – TradingView-Namen ändern')}&body=${encodeURIComponent(body)}`;
    find('[data-lsp-request-result]').hidden = false;
    find('[data-lsp-request-result]').scrollIntoView({ block: 'nearest' });
  });
  function invalidateRequest() {
    find('[data-lsp-name-form]').elements.next.setCustomValidity('');
    find('[data-lsp-request-result]').hidden = true;
    find('[data-lsp-request-mail]').removeAttribute('href');
  }
  find('[data-lsp-name-form]')?.addEventListener('input', invalidateRequest);
  find('[data-lsp-name-form]')?.addEventListener('change', invalidateRequest);
})();
