import { useState } from 'react';
import { dealers } from '../catalog/dealers';
import { T } from '../text';

/** Pick a dealer of this brand near you, agree, leave a phone or LINE. The prototype sends nothing. */
export function ContactDealer(props: { brandId: string; onClose: () => void }) {
  const mine = dealers.filter((d) => d.brandId === props.brandId);
  const provinces = [...new Set(mine.map((d) => d.province))];
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [dealer, setDealer] = useState('');
  const [consent, setConsent] = useState(false);
  const [contact, setContact] = useState('');
  const [sent, setSent] = useState(false);
  const districts = [...new Set(mine.filter((d) => d.province === province).map((d) => d.district))];
  const list = mine.filter((d) => d.province === province && (!district || d.district === district));
  const ready = !!dealer && consent && contact.trim().length >= 3;
  if (sent)
    return (
      <div className="contact">
        <p className="warn">{T.prototypeNotSent}</p>
        <button type="button" className="primary" onClick={props.onClose}>
          {T.close}
        </button>
      </div>
    );
  return (
    <div className="contact">
      <label className="select">
        <span>{T.province}</span>
        <select value={province} onChange={(e) => (setProvince(e.target.value), setDistrict(''), setDealer(''))}>
          <option value="">{T.choose}</option>
          {provinces.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      {province && (
        <label className="select">
          <span>{T.district}</span>
          <select value={district} onChange={(e) => (setDistrict(e.target.value), setDealer(''))}>
            <option value="">{T.allDistricts}</option>
            {districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
      )}
      {list.map((d) => (
        <button key={d.id} type="button" className="choice" aria-pressed={dealer === d.id} onClick={() => setDealer(d.id)}>
          {d.name}
          <small> {d.district}</small>
        </button>
      ))}
      {dealer && (
        <>
          <label className="consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{T.consent}</span>
          </label>
          <label className="num-field">
            <span>{T.phoneOrLine}</span>
            <div>
              <input value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="tel" />
            </div>
          </label>
          <button type="button" className="primary" disabled={!ready} onClick={() => setSent(true)}>
            {T.sendToDealer}
          </button>
        </>
      )}
    </div>
  );
}
