// Timers in a worker keep running on time when the page is busy or in the background.
let timer = 0;
onmessage = ({ data }) => {
  clearInterval(timer);
  timer = data === 'start' ? setInterval(() => postMessage(0), 25) : 0;
};
