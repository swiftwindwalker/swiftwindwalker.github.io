/* global L */
function roadMap(host, fallback, notice, onSelect, editButton) {
  const viewport = host.parentElement, loading = viewport.querySelector(".road-map-loading");
  const retry = notice.querySelector("button");
  let map, tiles, layers, resizeObserver, tileTimer, paintFrame;
  let rows = [], selected = new Set(), comparison = false;
  const coordinates = (point) => [Number(point.lat), Number(point.lon)];
  const valid = (point) => point && coordinates(point).every(Number.isFinite);
  function display(view) {
    viewport.dataset.mapView = view;
    // SVGElement does not reflect the HTML hidden attribute via a .hidden property.
    fallback.toggleAttribute("hidden", view !== "fallback");
    notice.hidden = view !== "fallback";
    loading.hidden = view !== "loading";
    host.inert = view !== "geography";
    if (host.inert) host.setAttribute("aria-hidden", "true");
    else host.removeAttribute("aria-hidden");
  }
  function visibleTile() {
    const bounds = host.getBoundingClientRect();
    return [...host.querySelectorAll("img.leaflet-tile-loaded")].some(tile => {
      if (!tile.complete || !tile.naturalWidth) return false;
      const rect = tile.getBoundingClientRect();
      return rect.left < bounds.right && rect.right > bounds.left &&
        rect.top < bounds.bottom && rect.bottom > bounds.top;
    });
  }
  function checkTiles(settled = false) {
    cancelAnimationFrame(paintFrame);
    paintFrame = requestAnimationFrame(() => {
      if (visibleTile()) display("geography");
      else if (settled) display("fallback");
    });
  }
  function startTileWait() {
    clearTimeout(tileTimer);
    tileTimer = setTimeout(() => checkTiles(true), 7000);
  }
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
      const edited = new Set();
      for (const {row,kind,index} of marks) {
        const line = document.createElement(onSelect && !row.incoming ? "button" : "p");
        if (onSelect && !row.incoming) {
          line.type = "button";
          line.addEventListener("click", () => { onSelect(row); map.closePopup(); });
        }
        line.textContent = `${comparison && !onSelect ? index === 0 ? "A · " : "B · " : ""}${kind} · ${row.id}`;
        popup.append(line);
        if (editButton && row.kind === "fixed_camera" && !row.history && !edited.has(row.id)) {
          edited.add(row.id);
          popup.append(editButton(row));
        }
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
  function stylesReady() {
    if (getComputedStyle(viewport).position !== "relative" ||
        getComputedStyle(host).position !== "absolute") return false;
    const pane = document.createElement("div");
    pane.className = "leaflet-pane";
    host.append(pane);
    const styled = getComputedStyle(pane).position === "absolute";
    pane.remove();
    return styled;
  }
  function start() {
    if (!window.L || !stylesReady()) {
      display("fallback");
      return false;
    }
    display("loading");
    host.hidden = false;
    map = L.map(host,{maxZoom:19,scrollWheelZoom:false,worldCopyJump:true,trackResize:false});
    map.attributionControl.setPrefix(false);
    L.control.scale({imperial:false}).addTo(map);
    tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
      maxZoom:19,
      referrerPolicy:"strict-origin-when-cross-origin",
      attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
    });
    tiles.on("loading", startTileWait)
      .on("tileload", () => checkTiles())
      .on("load", () => {
        clearTimeout(tileTimer);
        checkTiles(true);
      });
    tiles.addTo(map);
    layers = L.layerGroup().addTo(map);
    map.on("zoomend moveend", draw);
    resizeObserver = new ResizeObserver(() => {
      if (!map || !host.clientWidth || !host.clientHeight) return;
      map.invalidateSize({animate:false,debounceMoveend:true});
      checkTiles(!tiles.isLoading());
    });
    resizeObserver.observe(host);
    return true;
  }
  retry.onclick = () => {
    if (!rows.length) return;
    if (!map) {
      if (start()) { fit(); draw(); }
      return;
    }
    display("loading");
    startTileWait();
    map.invalidateSize({animate:false});
    tiles.redraw();
  };
  return {
    render(reports, compare = false) {
      rows = reports.filter(row => valid(row.original) && valid(row.representative));
      comparison = compare;
      if (!rows.length) { this.clear(); return; }
      if (!map && !start()) return;
      fit();
      draw();
    },
    select(ids) { selected = ids; draw(); },
    zoom(amount) {
      if (!map || viewport.dataset.mapView !== "geography") return false;
      map.setZoom(map.getZoom()+amount);
      return true;
    },
    fit,
    clear() {
      clearTimeout(tileTimer);
      cancelAnimationFrame(paintFrame);
      resizeObserver?.disconnect();
      tiles?.off();
      if (map) map.remove();
      map = undefined; tiles = undefined; layers = undefined; resizeObserver = undefined;
      rows = []; selected = new Set();
      host.hidden = true;
      display("idle");
    }
  };
}
