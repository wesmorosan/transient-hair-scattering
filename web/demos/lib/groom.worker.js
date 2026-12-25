// Builds the hairstyle once and its light map for every new light direction, away from the page's own thread.
import {groom, lightMap} from './groom.js';
let g = null;
onmessage = ({data}) => {
  if (data.strands) {
    g = groom(data.strands);
    postMessage({pos: g.pos.slice(), points: g.points});
  }
  const map = lightMap(g, data.light);
  postMessage({map, light: data.light}, [map.buffer]);
};
