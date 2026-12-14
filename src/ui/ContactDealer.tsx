import { MapPin, MessageCircle, Phone, X } from 'lucide-react';
import { useEffect } from 'react';
import { catalog } from '../catalog/active';
import type { ShopInfo } from '../catalog/types';
import { T } from '../text';
import { Overlay } from './Overlay';

/** A LINE ID as a link that opens a chat with it in the LINE app. */
const lineUrl = (id: string) => `https://line.me/R/ti/p/${encodeURIComponent(id.startsWith('@') ? id : `~${id}`)}`;

/**
 * The shop and its ways to reach it: call, LINE. `preview` (the back office's picture of it): the same, nothing to
 * tap through to a phone or a chat.
 */
export function ContactBody(props: { shop: Pick<ShopInfo, 'name' | 'logo' | 'address' | 'phone' | 'line'>; preview?: boolean }) {
  const { shop } = props;
  // several numbers: the button calls the first, and says that one
  const first = shop.phone.split(',')[0].trim();
  const tel = first.replace(/[^\d+]/g, '');
  const Act = props.preview ? 'span' : 'a';
  return (
    <>
      <div className="contact-shop">
        {shop.logo && <img src={shop.logo} alt="" />}
        <b>{shop.name}</b>
        {shop.address && (
          <small>
            <MapPin size={12} aria-hidden="true" /> {shop.address}
          </small>
        )}
      </div>
      {tel && (
        <Act className="primary contact-act" {...(props.preview ? {} : { href: `tel:${tel}` })}>
          <Phone size={18} aria-hidden="true" /> {T.callShop(first)}
        </Act>
      )}
      {shop.line && (
        <Act className="contact-act" {...(props.preview ? {} : { href: lineUrl(shop.line), target: '_blank', rel: 'noreferrer' })}>
          <MessageCircle size={18} aria-hidden="true" /> {T.lineShop(shop.line)}
        </Act>
      )}
      {!tel && !shop.line && <p className="hint">{T.noShopContact}</p>}
      <p className="hint">{T.contactNote}</p>
    </>
  );
}

/**
 * Contacting the shop this plan is priced by (UX review 1, real use): its phone and LINE as buttons that call or
 * chat, over the quote where the customer is looking. Nothing is collected or sent in the customer's name: a lead
 * passed to the shop's back office comes with the "customers who asked" page (spec wave 2).
 */
export function ContactDealer(props: { onClose: () => void }) {
  const { shop } = catalog();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [props]);
  return (
    <Overlay>
      <div className="contact-dim" onClick={props.onClose} />
      <div className="contact" role="dialog" aria-modal="true" aria-label={T.contactShop}>
        <button type="button" className="contact-close" aria-label={T.close} onClick={props.onClose}>
          <X size={20} aria-hidden="true" />
        </button>
        <ContactBody shop={shop} />
      </div>
    </Overlay>
  );
}
