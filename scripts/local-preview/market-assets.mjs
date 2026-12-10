// Leaflet's stylesheet resolves its built-in images relative to the CSS file.
export const leafletFiles={
 'market-leaflet.js':['dist/leaflet-src.esm.js','text/javascript; charset=utf-8'],
 'market-leaflet.css':['dist/leaflet.css','text/css; charset=utf-8'],
 'leaflet-LICENSE.txt':['LICENSE','text/plain; charset=utf-8'],
 ...Object.fromEntries(['layers.png','layers-2x.png','marker-icon.png','marker-icon-2x.png','marker-shadow.png']
  .map(name=>['images/'+name,['dist/images/'+name,'image/png']]))
};
