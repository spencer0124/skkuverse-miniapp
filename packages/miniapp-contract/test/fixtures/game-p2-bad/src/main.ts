/** Breaks P2: the page never boots through bootGame and never calls App.ready, so the app hears nothing from it. */
const status = document.querySelector('#status')!;
let score = 0;
document.querySelector('#start')!.addEventListener('click', () => {
  score += 1;
  status.textContent = `score ${score}`;
});
