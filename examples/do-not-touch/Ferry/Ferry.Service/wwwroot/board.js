const harbour = new URLSearchParams(location.search).get('harbour') ?? 'North Harbour';
const board = document.getElementById('board');

async function show() {
  const answer = await fetch(`/departures/${encodeURIComponent(harbour)}`);
  const decisions = await answer.json();
  board.replaceChildren(
    ...decisions.map(({ sailing, goes, reason }) => {
      const line = document.createElement('li');
      line.textContent = `${sailing.departure.slice(0, 5)} to ${sailing.to} ${reason}`;
      line.classList.toggle('cancelled', !goes);
      return line;
    }),
  );
}

setInterval(show, 60_000);
await show();
