/* global L */
function roadMap(host, fallback, notice, onSelect) {
  let map, layers, rows = [], selected = new Set(), comparison = false;
  let tileTimer, tileVisible = false;
  const coordinates = (point) => [Number(point.lat), Number(point.lon)];
  const valid = (point) => point && coordinates(point).every(Number.isFinite);
  const display = (loaded) => {
    host.classList.toggle("tiles-unavailable", !loaded);
    fallback.hidden = loaded;
    notice.hidden = loaded;
  };
  function draw() {
    if (!map) return;
    layers.clearLayers();
    const markers = [];
    rows.forEach((row, index) => {
      const color = row.incoming ? "#a94700" : comparison ? (index === 0 ? "#8634cc" : "#00758f") : row.kind === "police" ? "#0760af" : "#7134b5";
      const original = coordinates(row.original), representative = coordinates(row.representative);
      L.polyline([original, representative], {color, weight:2, dashArray:"4 5", interactive:false}).addTo(layers);
      if (comparison && (!rows.some(item => item.incoming) || row.incoming)) L.circle(original, {radius:300,color,dashArray:"6 4",weight:2,fillOpacity:.08,interactive:false}).addTo(layers);
      for (const [kind, position] of (row.incoming ? [["Pending observation",original]] : [["Original",original],["Representative",representative]])) {
        const point = map.latLngToLayerPoint(position);
        const group = markers.find(item => item.point.distanceTo(point) < (map.getZoom() < 15 ? 34 : 19));
        const mark = {row,kind,position,color,index};
        if (group) group.marks.push(mark);
        else markers.push({point,marks:[mark]});
      }
      const direction = row.coverage?.direction;
      if (!row.conflict && Number.isFinite(direction) && !row.coverage.bidirectional) {
        const radians = direction * Math.PI / 180, distance = 108;
        const end = [representative[0] + Math.cos(radians)*distance/111320,
          representative[1] + Math.sin(radians)*distance/(111320*Math.max(.01,Math.cos(representative[0]*Math.PI/180)))];
        L.polyline([representative,end],{color,weight:3,interactive:false}).addTo(layers);
        const arrow = document.createElement("span");
        arrow.className = "road-direction";
        arrow.style.transform = `rotate(${direction}deg)`;
        arrow.textContent = "▲";
        L.marker(end,{interactive:false,keyboard:false,icon:L.divIcon({html:arrow, className:"road-direction-icon",iconSize:[18,18]})}).addTo(layers);
      }
    });
    for (const {marks} of markers) {
      const first = marks[0], grouped = marks.length > 1;
      const icon = document.createElement("span");
      const hasOriginal = marks.some(mark => mark.kind === "Original");
      const representative = marks.find(mark => mark.kind === "Representative");
      icon.className = `road-location-dot${hasOriginal ? " original" : ""}${grouped ? " grouped" : ""}${marks.some(mark => selected.has(mark.row.id)) ? " selected" : ""}`;
      icon.style.setProperty("--marker-color",first.color);
      if (representative || grouped || first.row.incoming) {
        const dot = document.createElement("span");
        dot.className = "representative";
        if (grouped && new Set(marks.map(mark => mark.row.id)).size > 1) dot.textContent = String(marks.length);
        else if (first.row.incoming) dot.textContent = "!";
        else if (comparison && !onSelect) dot.textContent = first.index === 0 ? "A" : "B";
        icon.append(dot);
      }
      const popup = document.createElement("div");
      for (const {row,kind,index} of marks) {
        const line = document.createElement(onSelect && !row.incoming ? "button" : "p");
        if (onSelect && !row.incoming) {
          line.type = "button";
          line.addEventListener("click", () => { onSelect(row); map.closePopup(); });
        }
        line.textContent = `${comparison && !onSelect ? index === 0 ? "A · " : "B · " : ""}${kind} · ${row.id}`;
        popup.append(line);
      }
      const label = grouped ? `Open ${marks.length} positions` : `${first.kind} position, ${first.row.id}`;
      L.marker(first.position,{title:label,alt:label,icon:L.divIcon({html:icon,className:"road-location-icon",iconSize:[32,32]})})
        .bindPopup(popup).addTo(layers);
    }
  }
  function fit() {
    if (!map || !rows.length) return;
    map.invalidateSize();
    const bounds = L.latLngBounds(rows.flatMap(row => [coordinates(row.original), coordinates(row.representative)]));
    if (comparison) rows.forEach(row => bounds.extend(L.latLng(coordinates(row.original)).toBounds(600)));
    map.fitBounds(bounds,{padding:[30,30],maxZoom:17,animate:false});
  }
  return {
    render(reports, compare = false) {
      rows = reports.filter(row => valid(row.original) && valid(row.representative));
      comparison = compare;
      if (!rows.length || !window.L) { this.clear(); return; }
      if (!map) {
        host.hidden = false;
        display(false);
        map = L.map(host,{maxZoom:19,scrollWheelZoom:false,worldCopyJump:true});
        map.attributionControl.setPrefix(false);
        L.control.scale({imperial:false}).addTo(map);
        const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
          maxZoom:19,
          referrerPolicy:"strict-origin-when-cross-origin",
          attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
        });
        tiles.on("loading", () => {
          tileVisible = false;
          clearTimeout(tileTimer);
          tileTimer = setTimeout(() => { if (!tileVisible) display(false); }, 7000);
        }).on("tileload", () => { tileVisible = true; display(true); })
          .on("load", () => { clearTimeout(tileTimer); display(tileVisible); });
        tiles.addTo(map);
        layers = L.layerGroup().addTo(map);
        map.on("zoomend moveend", draw);
      }
      fit();
      draw();
    },
    select(ids) { selected = ids; draw(); },
    zoom(amount) { if (map && tileVisible) { map.setZoom(map.getZoom()+amount); return true; } return false; },
    fit,
    clear() {
      clearTimeout(tileTimer);
      if (map) map.remove();
      map = undefined; layers = undefined; rows = []; selected = new Set(); tileVisible = false;
      host.hidden = true;
      display(false);
    }
  };
}
