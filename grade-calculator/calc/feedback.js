'use strict';
/*
  Feedback form. Every message carries a label saying which part of the site it is about.

  FEEDBACK_ENDPOINT: paste a form URL here (Formspree or your own backend) and messages are sent to it
  as JSON {label, message, email, sentAt}. While it is empty, messages stay in the browser that wrote them.
*/
const FEEDBACK_ENDPOINT = '';
const Feedback = (() => {
  const LABELS = { grades: 'Grade calculator', calendar: 'Calendar' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const badge = about => `<span class="gf-label ${about}">${LABELS[about]}</span>`;

  /* host: { labels: ['grades'] or ['calendar','grades'], read(key, fallback), save(key, value), toast(text) } */
  function mount(root, host) {
    let about = host.labels[0], filter = '';
    let list = host.read('feedback', []);
    list = (Array.isArray(list) ? list : []).filter(f => f && LABELS[f.about] && typeof f.message === 'string');
    root.innerHTML = `<form class="gf-form">${host.labels.length > 1
      ? `<fieldset><legend>What is this about?</legend>${host.labels.map(k => `<label><input type="radio" name="gf-about" value="${k}"><span>${LABELS[k]}</span></label>`).join('')}</fieldset>`
      : `<p class="gf-one">Labelled ${badge(about)}</p>`}
      <label class="gf-field">Your message<textarea id="gf-message" rows="6" maxlength="2000" required placeholder="A wrong weight, a missing course, something that broke…"></textarea></label>
      <label class="gf-field">Email (optional, only if you want a reply)<input id="gf-email" type="email" maxlength="160" autocomplete="email"></label>
      <button class="gc-btn main" type="submit">${FEEDBACK_ENDPOINT ? 'Send feedback' : 'Save feedback'}</button>
      <p class="gc-hint">${FEEDBACK_ENDPOINT ? 'Your message goes to the people who run this site.' : 'Sending is not connected yet, so messages are only saved in this browser.'}</p></form>`;
    const form = root.querySelector('form'), message = root.querySelector('#gf-message'), email = root.querySelector('#gf-email'), button = root.querySelector('button');
    const radios = root.querySelectorAll('[name=gf-about]');
    radios.forEach(r => r.onchange = () => { about = r.value; });
    const setAbout = k => { if (host.labels.includes(k)) about = k; radios.forEach(r => { r.checked = r.value === about; }); };
    setAbout(about);
    form.onsubmit = async e => {
      e.preventDefault();
      const text = message.value.trim();
      if (!text) return message.focus();
      const item = { id: String(Date.now()), about, message: text, email: email.value.trim(), at: new Date().toISOString() };
      if (FEEDBACK_ENDPOINT) {
        button.disabled = true;
        try {
          const res = await fetch(FEEDBACK_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ label: LABELS[about], message: text, email: item.email, sentAt: item.at }) });
          if (!res.ok) throw new Error(String(res.status));
        } catch { host.toast('That did not send. Your message is still here, so try again.'); return; } finally { button.disabled = false; }
      }
      list.unshift(item); host.save('feedback', list); message.value = '';
      host.toast(FEEDBACK_ENDPOINT ? 'Feedback sent. Thank you.' : `Saved in this browser under ${LABELS[about]}.`);
      if (inbox) renderInbox(inbox);
    };
    let inbox = null;
    function renderInbox(el) {
      inbox = el;
      const shown = list.filter(f => !filter || f.about === filter);
      el.innerHTML = `<div class="gf-head"><h2>Feedback <small>${list.length}</small></h2>${host.labels.length > 1 ? `<div class="gf-filter">${['', ...host.labels].map(k => `<button type="button" data-filter="${k}" aria-pressed="${filter === k}">${LABELS[k] || 'All'}</button>`).join('')}</div>` : ''}</div>`
        + (shown.map(f => `<article class="gf-item"><div>${badge(f.about)}<time>${new Date(f.at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })}</time>${f.email ? `<span>${esc(f.email)}</span>` : ''}<button type="button" data-delete="${esc(f.id)}">Delete</button></div><p>${esc(f.message)}</p></article>`).join('') || '<p class="gc-hint">No feedback here yet.</p>');
      el.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filter = b.dataset.filter; renderInbox(el); });
      el.querySelectorAll('[data-delete]').forEach(b => b.onclick = () => { list = list.filter(f => f.id !== b.dataset.delete); host.save('feedback', list); renderInbox(el); });
    }
    return { setAbout, renderInbox };
  }
  return { mount };
})();
