const status = document.querySelector('#status')!;
let score = 0;
document.querySelector('#start')!.addEventListener('click', () => {
  score += 1;
  status.textContent = `score ${score}`;
});
