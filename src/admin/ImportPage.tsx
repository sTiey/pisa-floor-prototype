import { ArrowLeft, Check, Download, FileSpreadsheet, FolderOpen, LoaderCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ListingRow, Person, ProductInput } from '../catalog/backoffice';
import { MATERIAL_TYPES } from '../catalog/formula';
import { productFromInput } from '../catalog/productInput';
import { cellOf } from '../catalog/importMap';
import { photoShape } from '../catalog/kindForm';
import type { ImportPreview } from '../catalog/importPreview';
import { averageHex } from '../render/textures';
import { T } from '../text';
import * as api from './api';
import { explain } from './explain';
import { remakeCard } from './FacePhotos';
import { cropToJpeg, fitCrop } from './crop';
import { matchImages } from './images';
import { rowIssueText, valueText } from './importText';
import { hashOf } from './nav';
import { priceText } from './PriceEdit';
import { sizeText } from './Thumb';
import { readSheet, templateCsv, toRecords } from './sheet';

const I = T.admin.importPage;
const P = T.admin.products;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const cellCode = (rec: Record<string, string>) => cellOf(rec, 'code');

/** A new row's kind, size and price as the shop's list will say them. */
function soldAs(i: ProductInput): string {
  const p = productFromInput(i);
  return [MATERIAL_TYPES.find((t) => t.id === p.materialType)?.name, sizeText(p), `${priceText(p.priceThb)}${p.pack ? T.per[p.pack] : `/${P.units[p.priceUnit]}`}`].join(' · ');
}

type Done = { added: number; updated: number; pulled: number; skipped: ImportPreview['errors'] };

/**
 * Many products at once (spec 2026-12-12 §8), as three steps down a rail (ref Renewright's ladder): the file (dropped
 * or chosen; the template beside it), a check of what it would do (added, changed old → new, offered from the
 * Library, wrong with why) before anything is saved, then a folder of face photos matched by file name. Each step
 * says its own problems where it is.
 */
export function ImportPage(props: { me: Person }) {
  const [rows, setRows] = useState<Record<string, string>[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [useLib, setUseLib] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<Done | null>(null);
  const [reading, setReading] = useState(false);
  const [fileMsg, setFileMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [over, setOver] = useState(false);
  const [photos, setPhotos] = useState<{ matched: { file: File; code: string; face: number }[]; unmatched: { name: string; reason: string }[] } | null>(null);
  // pictures left out, each with why (the folder's and any that would not open or upload): kept on screen after the upload
  const [skipped, setSkipped] = useState<{ name: string; reason: string }[]>([]);
  const [progress, setProgress] = useState<{ i: number; n: number } | null>(null);
  const [photoMsg, setPhotoMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  // the photo names' example uses a code the shop really has (UX review: KT6012 was nobody's)
  const [egCode, setEgCode] = useState('KT6012');
  useEffect(() => {
    void api.listings().then((l) => {
      const own = l.find((r) => r.source === 'own' || props.me.role === 'sp');
      if (own) setEgCode(own.product.code);
    }, () => undefined);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const read = async (file: File | undefined) => {
    if (!file) return;
    // a new file replaces the old one entirely: no tick and name left from a file that is gone
    setPreview(null);
    setDone(null);
    setRows(null);
    setFileName('');
    setFileMsg('');
    setSaveMsg('');
    setReading(true);
    try {
      const recs = toRecords(await readSheet(file)).rows;
      if (!recs.length) return setFileMsg(I.fileFailed(file.name, I.empty));
      const p = await api.previewImport(recs);
      setRows(recs);
      setFileName(file.name);
      setPreview(p);
      setUseLib(new Set(p.library.map((l) => l.productId)));
    } catch (e) {
      setFileMsg(I.fileFailed(file.name, e instanceof Error && e.message === 'not a sheet' ? I.notSheet : explain(e)));
    } finally {
      setReading(false);
    }
  };
  const commit = async () => {
    if (!rows) return;
    setSaving(true);
    setSaveMsg('');
    try {
      const r = await api.commitImport(rows, [...useLib]);
      // the rows left out stay on screen: the shop fixes them in the file and imports again
      setDone({ ...r, skipped: preview?.errors ?? [] });
      setPreview(null);
    } catch (e) {
      setSaveMsg(explain(e));
    } finally {
      setSaving(false);
    }
  };
  const toPhotos = () => {
    const b = folderRef.current?.previousElementSibling as HTMLElement | null;
    b?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    b?.focus({ preventScroll: true });
  };
  const recOf = (row: number) => rows?.find((r) => Number(r._row) === row) ?? rows?.[row - 2];
  // photos only for products this person may picture: the shop's own (and the Library's for SP)
  const pictured = (r: ListingRow) => r.source === 'own' || props.me.role === 'sp';
  const folder = async (files: File[]) => {
    if (!files.length) return;
    setPhotoMsg('');
    const list = (await api.listings()).filter(pictured);
    const m = matchImages(
      files.map((f) => f.name),
      list.map((r) => r.product.code),
    );
    const byName = new Map(files.map((f) => [f.name, f]));
    setPhotos({ matched: m.matched.map((x) => ({ file: byName.get(x.name)!, code: x.code, face: x.face })), unmatched: m.unmatched });
    setSkipped([]);
  };
  const upload = async () => {
    if (!photos) return;
    try {
      const page = await api.formulas();
      const list = (await api.listings()).filter(pictured);
      const touched = new Set<string>();
      const left = [...photos.unmatched];
      let ok = 0;
      for (const [i, x] of photos.matched.entries()) {
        setProgress({ i: i + 1, n: photos.matched.length });
        const row = list.find((r) => r.product.code === x.code)!;
        const src = await createImageBitmap(x.file).catch(() => null);
        if (!src) {
          left.push({ name: x.file.name, reason: 'open' });
          continue;
        }
        try {
          const shape = photoShape(row.product);
          if (!shape) {
            left.push({ name: x.file.name, reason: 'colour' });
            continue;
          }
          const r = fitCrop(src.width, src.height, shape);
          const c = Object.assign(document.createElement('canvas'), { width: 24, height: 24 });
          c.getContext('2d')!.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, 24, 24);
          await api.putFace(row.product.id, x.face, await cropToJpeg(src, r), averageHex(c.getContext('2d')!.getImageData(0, 0, 24, 24).data));
          touched.add(row.listingId);
          ok++;
        } catch (e) {
          left.push({ name: x.file.name, reason: `failed:${explain(e)}` });
        } finally {
          src.close();
        }
      }
      // each product's card made again, with its new photos
      for (const r of (await api.listings()).filter((x) => touched.has(x.listingId))) await remakeCard(r.product, page, '');
      setPhotoMsg(I.uploadedSome(ok, left.length));
      setSkipped(left);
      setPhotos(null);
    } catch (e) {
      setPhotoMsg(explain(e));
    } finally {
      setProgress(null);
    }
  };

  const total = preview ? preview.add.length + preview.update.length + preview.library.length : 0;
  const step2 = done ? 'done' : preview ? 'now' : 'next';
  // the counts, once each (the lists under them carry no count again); a kind with none is left out
  const counts =
    preview &&
    [
      { key: 'add', n: preview.add.length, label: I.add },
      { key: 'upd', n: preview.update.length, label: I.update },
      { key: 'lib', n: preview.library.length, label: I.library },
      { key: 'bad', n: preview.errors.length, label: I.errors },
      { key: 'same', n: preview.unchanged, label: I.unchanged },
    ].filter((c) => c.n > 0);
  const ErrorRows = (p: { list: ImportPreview['errors'] }) => (
    <ul className="adm-rows">
      {p.list.map((e) => (
        <li key={e.row}>
          <span className="adm-rows-k">
            {I.row(e.row)}
            {recOf(e.row) && cellCode(recOf(e.row)!) && <small> · {cellCode(recOf(e.row)!)}</small>}
          </span>
          <span>{e.issues.map((i) => rowIssueText(i, recOf(e.row))).join(' · ')}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="adm-page adm-import">
      <a className="adm-crumb" href={hashOf({ page: 'products' })}>
        <ArrowLeft size={16} aria-hidden="true" />
        {P.crumb}
      </a>
      <header className="adm-ph">
        <div>
          <h1 className="adm-h1">{T.admin.pages.import}</h1>
          <p className="adm-sub">{I.note}</p>
        </div>
      </header>

      <ol className="adm-stepper">
        {/* 1: the file */}
        <li className={rows ? 'done' : 'now'}>
          <span className="adm-step-n" aria-hidden="true">
            {rows ? <Check size={16} /> : 1}
          </span>
          <div className="adm-step-body">
            <h2>{I.s1}</h2>
            {fileName && !reading ? (
              // read: one line (the file, its rows, another file), not the drop area again
              <div
                className={over ? 'adm-filed over' : 'adm-filed'}
                onDragOver={(e) => (e.preventDefault(), setOver(true))}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => (e.preventDefault(), setOver(false), void read(e.dataTransfer.files[0]))}
              >
                <FileSpreadsheet size={20} aria-hidden="true" />
                <span>
                  <b>{fileName}</b> · {I.rowsRead(rows?.length ?? 0)}
                </span>
                <button type="button" className="adm-btn" disabled={saving} onClick={() => fileRef.current?.click()}>
                  {I.otherFile}
                </button>
              </div>
            ) : (
              <div
                className={over ? 'adm-drop over' : 'adm-drop'}
                onDragOver={(e) => (e.preventDefault(), setOver(true))}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => (e.preventDefault(), setOver(false), void read(e.dataTransfer.files[0]))}
              >
                <FileSpreadsheet size={28} aria-hidden="true" />
                {reading ? (
                  <p role="status">
                    <LoaderCircle size={16} className="spin" aria-hidden="true" /> {I.reading}
                  </p>
                ) : (
                  <p>
                    {/* a phone has nothing to drag a file from */}
                    <span className="adm-fine">{I.dropHere}</span>
                    <span className="adm-coarse">{I.pickHere}</span>
                  </p>
                )}
                <button type="button" className="adm-btn adm-primary" disabled={reading || saving} onClick={() => fileRef.current?.click()}>
                  {I.chooseFile}
                </button>
              </div>
            )}
            <input ref={fileRef} type="file" accept=".xlsx,.csv" hidden onChange={(e) => (void read(e.target.files?.[0]), (e.target.value = ''))} />
            {fileMsg && (
              <p className="adm-step-msg adm-bad" role="alert">
                {fileMsg}
              </p>
            )}
            {!fileName && (
              <p className="adm-step-aside">
                {I.noFile}{' '}
                <button type="button" className="adm-link" onClick={() => download(I.templateName, templateCsv())}>
                  <Download size={14} aria-hidden="true" /> {I.template}
                </button>
              </p>
            )}
          </div>
        </li>

        {/* 2: what the file would do, checked before anything is saved */}
        <li className={step2}>
          <span className="adm-step-n" aria-hidden="true">
            {done ? <Check size={16} /> : 2}
          </span>
          <div className="adm-step-body">
            <h2>{I.s2}</h2>
            {step2 === 'next' && <p className="adm-step-aside">{I.step3Wait}</p>}
            {done && (
              <div className="adm-done" role="status" tabIndex={-1} ref={doneRef}>
                <p>
                  <b>{I.doneTitle}</b> {I.doneCounts(done.added, done.updated, done.pulled)}
                </p>
                {done.skipped.length > 0 && (
                  <details open className="adm-list-sec bad">
                    <summary>{I.skippedRows(done.skipped.length)}</summary>
                    <p className="adm-step-aside">{I.skippedHint}</p>
                    <ErrorRows list={done.skipped} />
                  </details>
                )}
                {/* next: the photos of what came in (step 3); the products page is a link */}
                <button type="button" className="adm-btn adm-primary" onClick={toPhotos}>
                  {I.toPhotos}
                </button>
                <a className="adm-link" href={hashOf({ page: 'products' })}>
                  {T.admin.library.goProducts}
                </a>
              </div>
            )}
            {preview && counts && (
              <>
                {/* each count a number with its word (osler); the ones that need a look are coloured */}
                <ul className="adm-stats">
                  {counts.map((c) => (
                    <li key={c.key} className={c.n ? c.key : `${c.key} zero`}>
                      <b>{c.n}</b>
                      <span>{c.label}</span>
                    </li>
                  ))}
                </ul>
                {preview.errors.length > 0 && (
                  <details open className="adm-list-sec bad">
                    <summary>{I.errors}</summary>
                    <p className="adm-step-aside">{I.errorsHint}</p>
                    <ErrorRows list={preview.errors} />
                  </details>
                )}
                {preview.update.length > 0 && (
                  <details open className="adm-list-sec">
                    <summary>{I.update}</summary>
                    <ul className="adm-rows">
                      {preview.update.map((u) => (
                        <li key={u.row}>
                          <span className="adm-rows-k">{u.code}</span>
                          <span>
                            {u.changes.map((c, i) => (
                              <span key={c.field} className="adm-change">
                                {i > 0 && ' · '}
                                {P.fields[c.field] ?? c.field} <s>{valueText(c.field, c.from)}</s> → <b>{valueText(c.field, c.to)}</b>
                              </span>
                            ))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {preview.library.length > 0 && (
                  <details open className="adm-list-sec">
                    <summary>{I.library}</summary>
                    <p className="adm-step-aside">{I.libraryHint}</p>
                    <ul className="adm-rows">
                      {preview.library.map((l) => (
                        <li key={l.row}>
                          <label className="adm-rows-check">
                            <input
                              type="checkbox"
                              checked={useLib.has(l.productId)}
                              onChange={() => setUseLib((s) => (s.has(l.productId) ? new Set([...s].filter((x) => x !== l.productId)) : new Set([...s, l.productId])))}
                            />
                            <span className="adm-rows-k">{l.code}</span>
                            <span>{l.name}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {preview.add.length > 0 && (
                  <details className="adm-list-sec">
                    <summary>{I.add}</summary>
                    <ul className="adm-rows">
                      {preview.add.map((a) => (
                        <li key={a.row}>
                          <span className="adm-rows-k">{a.code}</span>
                          <span>
                            {a.name}
                            {/* what it will be sold as: a price by another unit, or a size in another, shows here */}
                            <small className="adm-rows-as">{soldAs(a.input)}</small>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {/* the one thing to do with the check: at the foot of the screen, like the Library's bar */}
                <div className="adm-pickbar" role="region" aria-label={I.s2}>
                  <span>
                    <b>{total ? I.willImport(total) : I.nothingToDo}</b>
                    {preview.errors.length > 0 && <small>{I.willSkip(preview.errors.length)}</small>}
                    {saveMsg && (
                      <small className="adm-pickbar-bad" role="alert">
                        {saveMsg}
                      </small>
                    )}
                  </span>
                  <button type="button" className="adm-btn adm-primary" disabled={!total || saving} onClick={() => void commit()}>
                    {saving && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
                    {I.confirm(total)}
                  </button>
                </div>
              </>
            )}
          </div>
        </li>

        {/* 3: face photos for many products at once (optional) */}
        <li className={photos || skipped.length || photoMsg ? 'now' : 'next optional'}>
          <span className="adm-step-n" aria-hidden="true">
            3
          </span>
          <div className="adm-step-body">
            <h2>
              {I.s3} <small>{I.optional}</small>
            </h2>
            <p className="adm-step-aside">{I.folderRule}</p>
            <p className="adm-names" aria-label={I.namesEg}>
              {[`${egCode}-1.jpg`, `${egCode}-2.jpg`, `${egCode}.jpg`].map((n) => (
                <code key={n}>{n}</code>
              ))}
            </p>
            <div className="adm-step-act">
              <button type="button" className="adm-btn" disabled={!!progress} onClick={() => folderRef.current?.click()}>
                <FolderOpen size={16} aria-hidden="true" />
                {I.chooseFolder}
              </button>
              <input
                ref={folderRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                {...{ webkitdirectory: '' }}
                onChange={(e) => {
                  // the list is copied out first: clearing the field (so the same folder can be picked again) empties it
                  const files = [...(e.target.files ?? [])];
                  e.target.value = '';
                  void folder(files);
                }}
              />
              {photos && (
                <button type="button" className="adm-btn adm-primary" disabled={!photos.matched.length || !!progress} onClick={() => void upload()}>
                  {I.upload(photos.matched.length)}
                </button>
              )}
            </div>
            {photos && <p className="adm-step-aside">{I.matched(photos.matched.length)}</p>}
            {progress && (
              <div className="adm-progress" role="progressbar" aria-valuemin={0} aria-valuemax={progress.n} aria-valuenow={progress.i} aria-label={I.progress(progress.i, progress.n)}>
                <span style={{ width: `${(progress.i / progress.n) * 100}%` }} />
                <small>{I.progress(progress.i, progress.n)}</small>
              </div>
            )}
            {photoMsg && (
              <p className="adm-step-msg" role="status">
                {photoMsg}
              </p>
            )}
            {photos && photos.unmatched.length > 0 && <SkipList title={I.unmatched(photos.unmatched.length)} list={photos.unmatched} />}
            {!photos && skipped.length > 0 && <SkipList title={I.unmatched(skipped.length)} list={skipped} />}
          </div>
        </li>
      </ol>
    </section>
  );
}

/** Pictures left out, each with why. */
function SkipList(props: { title: string; list: { name: string; reason: string }[] }) {
  const why = (r: string) => (r.startsWith('failed:') ? `${I.skip.failed}: ${r.slice(7)}` : (I.skip[r] ?? r));
  return (
    <details className="adm-list-sec bad" open>
      <summary>{props.title}</summary>
      <ul className="adm-rows">
        {props.list.map((x) => (
          <li key={x.name}>
            <span className="adm-rows-k">{x.name}</span>
            <span>{why(x.reason)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
