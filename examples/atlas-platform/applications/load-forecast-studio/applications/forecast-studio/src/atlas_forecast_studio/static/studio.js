// A choice shows its forecast at once; without this script the button of the form does it.
for (const form of document.querySelectorAll('form[data-sends]')) {
  document.body.classList.add('sends');
  form.addEventListener('change', () => form.submit());
}

// The hour under the pointer, with its numbers beside it.
for (const chart of document.querySelectorAll('.chart')) {
  const points = JSON.parse(chart.dataset.points);
  const pointer = chart.querySelector('.pointer');
  const cross = pointer.querySelector('.cross');
  const dot = pointer.querySelector('.dot');
  const tip = chart.parentElement.querySelector('.tip');
  const width = chart.viewBox.baseVal.width;

  chart.addEventListener('pointermove', (event) => {
    const box = chart.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * width;
    const near = points.reduce((best, one) => (Math.abs(one.x - x) < Math.abs(best.x - x) ? one : best));
    cross.setAttribute('x1', near.x);
    cross.setAttribute('x2', near.x);
    cross.setAttribute('y1', chart.dataset.top);
    cross.setAttribute('y2', chart.dataset.bottom);
    dot.setAttribute('cx', near.x);
    dot.setAttribute('cy', near.y);
    const lines = near.m === undefined ? [`Expected ${near.e} MW`, `Between ${near.l} and ${near.h} MW`] : [`Measured ${near.m} MW`];
    if (near.u !== undefined && near.u !== near.e) {
      lines.push(`Without waiting ${near.u} MW`);
    }
    tip.textContent = [near.t, ...lines].join('\n');
    pointer.removeAttribute('hidden');
    tip.hidden = false;
    const left = (near.x / width) * box.width;
    tip.style.left = `${left > box.width / 2 ? left - tip.offsetWidth - 12 : left + 12}px`;
  });
  chart.addEventListener('pointerleave', () => {
    pointer.setAttribute('hidden', '');
    tip.hidden = true;
  });
}
