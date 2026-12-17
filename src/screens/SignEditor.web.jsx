import ParkingLoader from '../components/ParkingLoader';
import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';

export function SignMap({ rows, selected, onSelect, onArea, point, onPoint }) {
  const container = useRef(null);
  const map = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [moving, setMoving] = useState(false);
  // A pin move is a local draft. Keep the selected record intact until the edit is confirmed.
  const focus = point || selected;
  const lat = focus?.latitude;
  const lng = focus?.longitude;

  useEffect(() => {
    try {
      const instance = new mapboxgl.Map({
        container: container.current, accessToken: process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN,
        style: 'mapbox://styles/mapbox/streets-v12', center: [-73.985,40.748], zoom: 12,
      });
      map.current = instance;
      instance.addControl(new mapboxgl.NavigationControl({ showCompass: false }));
      instance.once('load', () => { setReady(true); setFailed(false); });
      instance.on('error', e => { if (!instance.loaded() && !e.sourceId) setFailed(true); });
      const observer = new ResizeObserver(() => instance.resize());
      observer.observe(container.current);
      return () => { observer.disconnect(); instance.remove(); map.current = null; };
    } catch {
      const frame = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(frame);
    }
  }, []);

  useEffect(() => {
    if (Number.isFinite(lng) && Number.isFinite(lat)) map.current?.easeTo({ center: [lng,lat], zoom: 17, duration: 450 });
  }, [lat,lng]);

  useEffect(() => {
    if (!map.current) return;
    const markers = rows.map(row => {
      const active = row.id === selected?.id;
      const position = active && point ? point : row;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ops-pin' + (active ? ' selected' : '');
      button.title = row.street || row.category;
      button.onclick = e => { e.stopPropagation(); onSelect(row); };
      return new mapboxgl.Marker({ element: button }).setLngLat([position.longitude, position.latitude]).addTo(map.current);
    });
    return () => markers.forEach(marker => marker.remove());
  }, [rows,selected,point,onSelect]);

  useEffect(() => {
    const instance = map.current;
    if (!moving || !instance || !onPoint) return;

    const move = ({ lngLat }) => {
      onPoint({ latitude: +lngLat.lat.toFixed(7), longitude: +lngLat.lng.toFixed(7) });
      setMoving(false);
    };

    instance.on('click', move);
    return () => instance.off('click', move);
  }, [moving,onPoint]);

  return <div className="ops-map">
    <div className="ops-map-frame">
      <div ref={container} className="ops-canvas" />
      {!failed && !ready && <ParkingLoader label="Loading sign map" />}
    </div>
    {failed ? <p role="alert">Map unavailable. Check the Mapbox token and connection.</p> :
      <div className="ops-row">
        {onArea && <button type="button" onClick={() => map.current && onArea(map.current.getBounds().toArray().flat().join(','))}>Search this area</button>}
        {onPoint && <button type="button" aria-pressed={moving} onClick={() => setMoving(!moving)}>
          {moving ? 'Click the new position · Cancel' : 'Move pin'}</button>}
      </div>}
  </div>;
}

export default function SignEditor({ sign, rows, select, area, save, busy }) {
  const [draft, setDraft] = useState(sign);

  const field = (name, label, required = false) => <label>{label}
    <input required={required} maxLength={name === 'borough' ? 80 : 255} value={draft[name] || ''}
      onChange={e => setDraft({ ...draft, [name]: e.target.value })} />
  </label>;

  return <div className="ops-card">
    <SignMap rows={rows} selected={sign} point={draft} onSelect={select} onArea={area}
      onPoint={point => setDraft({ ...draft, ...point })} />
    <form className="ops-stack" onSubmit={e => {
      e.preventDefault();
      const { street, borough, description, signCode, flag, latitude, longitude } = draft;
      save('signs/' + sign.id, 'PATCH', { street, borough, description, signCode: signCode || '', flag,
        latitude, longitude, version: sign.updatedAt }, 'Save changes to ' + street);
    }}>
      <div className="ops-row"><h3>Edit sign</h3><small>{draft.latitude.toFixed(5)}, {draft.longitude.toFixed(5)}</small></div>
      <small>{sign.sourceId}</small>
      {field('street','Street',true)}
      <div className="ops-pair">{field('borough','Borough')}{field('signCode','Sign code')}</div>
      <label>Regulation<textarea required rows={3} maxLength={2000} value={draft.description || ''}
        onChange={e => setDraft({ ...draft, description: e.target.value })} /></label>
      <label>Review flag<select value={draft.flag || ''} onChange={e => setDraft({ ...draft, flag: e.target.value || null })}>
        <option value="">No flag</option>{['Review','Outdated','Conflicting','Removed'].map(v => <option key={v}>{v}</option>)}
      </select></label>
      <small>Flags are for internal review. Rule and position changes affect the public map.</small>
      <button className="primary" disabled={busy}>Review changes</button>
    </form>
  </div>;
}
