// ---------- The stack: scrolling lifts one layer out at a time ----------
const rig = document.querySelector('.rig');
rig.classList.add('packed');
requestAnimationFrame(() => setTimeout(() => rig.classList.remove('packed'), 250));

const small = matchMedia('(max-width: 860px)');
const steps = [...document.querySelectorAll('.step')];
function pickLayer() {
  // The step crossing this line on the screen decides which layer is out
  const line = innerHeight * (small.matches ? 0.72 : 0.5);
  const current = steps.findLast((s) => s.getBoundingClientRect().top <= line) || steps[0];
  rig.dataset.active = current.dataset.step;
}
addEventListener('scroll', pickLayer, { passive: true });
addEventListener('resize', pickLayer);
pickLayer();

// ---------- Contact form ----------
// Sends without leaving the page. Without JavaScript the form still posts normally.
const form = document.getElementById('contact-form');
const formStatus = document.getElementById('form-status');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  formStatus.textContent = 'Sending…';
  try {
    const res = await fetch(form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    const data = await res.json();
    if (!res.ok || String(data.success) !== 'true') throw new Error(data.message);
    form.reset();
    formStatus.textContent = 'Message sent. Thank you, I’ll reply by email.';
  } catch (err) {
    console.warn('Contact form:', err.message);
    // Nothing typed is lost: the same message opens in the visitor's own email app
    const { name, email, message } = Object.fromEntries(new FormData(form));
    const link = document.createElement('a');
    link.href = 'mailto:nellmuriuki@gmail.com?subject=' + encodeURIComponent('Message from ' + name) +
      '&body=' + encodeURIComponent(message + '\n\n' + name + '\n' + email);
    link.textContent = 'Send it from your email app';
    formStatus.replaceChildren('The form isn’t working right now. ', link, ' and your message will already be filled in.');
  }
  button.disabled = false;
});
