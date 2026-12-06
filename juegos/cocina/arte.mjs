const outline = 'stroke="#332623" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';

const ingredients = {
  carrot: '<path fill="#ff9550" d="M20 14c-5-5-10-3-12 2L3 29c-.5 2 1 3 3 2l13-6c5-3 5-7 1-11Z"/><path fill="none" stroke="#42835a" d="m20 14 7-8m-5 9 9-3m-12 .5 2-9"/><path fill="none" stroke="#b75e36" d="m10 20 3 2m2-6 3 2"/>',
  pepper: '<path fill="#e96e62" d="M18 10c7-7 14 1 12 9-2 10-8 13-12 10-7 4-13-1-14-9-2-8 7-15 14-10Z"/><path fill="none" stroke="#42835a" d="M17 13c-2-5 0-8 4-10"/><path fill="none" stroke="#ad4844" d="M22 17c2 4 0 7-1 9"/>',
  mushroom: '<path fill="#fff1db" d="M13 17h8l2 11c-3 3-10 3-12 0Z"/><path fill="#ce986e" d="M3 19C3 9 9 5 17 5s14 5 14 14c-8 3-20 3-28 0Z"/><path fill="none" stroke="#f3c4a0" d="M9 13c1-2 3-3 5-3"/>',
  rice: '<path fill="#fff4d8" d="M4 17c0-4 3-5 6-5 0-4 6-6 8-3 4-2 7 0 8 4 3 0 4 3 4 4Z"/><path fill="#e4bd68" d="M3 17h28c-1 7-6 12-14 12S4 24 3 17Z"/><path fill="none" stroke="#986947" d="m11 12 1 1m9-1 1 1m-6 1 1 1"/>',
};

const stationIcons = {
  cut: '<rect x="3" y="7" width="28" height="22" rx="4" fill="#eec08c"/><path fill="#fcf1df" d="M8 22c4-6 9-9 16-12l-5 11Z"/><path d="m19 21 6 3" stroke="#965e43"/>',
  cook: '<rect x="4" y="6" width="26" height="23" rx="5" fill="#465451"/><circle cx="17" cy="17" r="7" fill="#e18a52"/><path stroke="#ffdf9b" fill="none" d="M14 18c-1-3 4-3 4-1 0 2-3 3-4 1Z"/>',
  serve: '<path fill="#fff0cb" d="M6 24v-2a11 11 0 0 1 22 0v2ZM4 25h26m-13-15V7"/><path fill="none" stroke="#faac63" d="M10 20a7 7 0 0 1 4-5"/>',
  trash: '<path fill="#d0a9c2" d="m8 12 2 17h14l2-17Z"/><path fill="#edcde1" d="M6 12h22M13 11V7h8v4m-6 6v7m5-7v7"/>',
  plate: '<circle cx="17" cy="17" r="13" fill="#fff6dd"/><circle cx="17" cy="17" r="8" stroke="#c0a582" fill="none"/>',
  handoff: '<path stroke="#23483e" fill="none" d="M5 12h22m-6-6 6 6-6 6m8 5H7m6-6-6 6 6 6"/>',
};

const animals = [
  { fur: '#e99b62', face: '#fff0dc', ears: '<path d="m6 16 1-12 11 8m10 4L27 4l-11 8" /><path fill="#ffc1a5" stroke="none" d="m9 8 1 7 4-3Zm16 0-1 7-4-3Z"/>', head: '<path d="M4 21c0-8 7-12 13-12s13 4 13 12-6 11-13 11S4 29 4 21Z"/>' },
  { fur: '#d8c0e8', face: '#f7ebff', ears: '<path d="M10 17C4 12 6 1 10 1s6 9 5 14m9 2c6-5 4-16 0-16s-6 9-5 14"/><path stroke="#a372aa" d="m10 5 1 6m13-6-1 6"/>', head: '<ellipse cx="17" cy="21" rx="13" ry="11"/>' },
  { fur: '#edc16f', face: '#fff0cc', ears: '<path d="m5 18 1-12 10 6m13 6L28 6l-10 6"/><path fill="#e99e91" stroke="none" d="m8 10 1 6 4-3Zm18 0-1 6-4-3Z"/>', head: '<ellipse cx="17" cy="21" rx="13" ry="11"/>' },
  { fur: '#8dc798', face: '#e1f0b8', ears: '', head: '<path d="M3 22c0-5 3-7 3-9 0-6 7-8 10-3h2c3-5 10-3 10 3 0 2 3 4 3 9 0 7-6 10-14 10S3 29 3 22Z"/>' },
  { fur: '#b68469', face: '#f3c8a4', ears: '<circle cx="8" cy="11" r="5"/><circle cx="26" cy="11" r="5"/>', head: '<ellipse cx="17" cy="21" rx="13" ry="11"/>' },
];

export function icon(name, x = 0, y = 0, size = 34) {
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 34 34" aria-hidden="true">
    <g ${outline}>${ingredients[name] ?? stationIcons[name]}</g>
  </svg>`;
}

export function animal(index, x = 0, y = 0, size = 34, chef = false) {
  const { fur, face, ears, head } = animals[index];
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 34 38" aria-hidden="true">
    <g transform="translate(0 4)" ${outline} fill="${fur}">
      ${ears}${head}
      <path fill="${face}" stroke="none" d="M7 24c1-3 7-1 10 0 3-1 9-3 10 0-2 4-5 6-10 6s-8-2-10-6Z"/>
      <path d="M11 20v.7m12-.7v.7m-7 4h2"/>
      ${chef ? '<path fill="#fff9ea" d="M12 13v-3c-5-2-3-7 1-7 1-4 7-4 8 0 4 0 6 5 1 7v3Z"/>' : ''}
    </g>
  </svg>`;
}

export function dish(ingredients, x = 0, y = 0, size = 54) {
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 54 54" aria-hidden="true">
    ${icon('plate', 0, 0, 54)}
    ${ingredients.map((ingredient, i) => icon(ingredient, 10 + (i % 2) * 14, 10 + Math.floor(i / 2) * 15, 20)).join('')}
  </svg>`;
}
