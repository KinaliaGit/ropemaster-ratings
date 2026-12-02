import qrcode from "qrcode-generator";
import { POSTER, type PosterBlock, type PosterFocus, type PosterModel, type PosterStyle } from "@/lib/event-poster";

// Dibujo del póster (KIN-767, rediseño KIN-807) para `ImageResponse` (Satori): SOLO flexbox, y todo contenedor con varios hijos lleva display: flex.
// Foto a todo el póster con sombra y los datos abajo en dos columnas. Dos estilos: "limpio" (Moderno) y "gigante" (Rodeo: nombre en una hebilla).

const INK = "#140d08";
const CREAM = "#f7f0e2";
const GOLD = "#e9c98f";
const SOFT = "rgba(247,240,226,0.85)";
const MUTED = "rgba(247,240,226,0.7)";
const LINE = "rgba(247,240,226,0.35)";
const LOGO_MAX = { width: 180, height: 96 };

// Tamaño del logo a SU proporción (un PNG lo dice en su cabecera), para redondear sus esquinas sin márgenes sobrantes.
function logoSize(dataUri: string): { width: number; height: number } {
  const head = Buffer.from(dataUri.slice(dataUri.indexOf(",") + 1, dataUri.indexOf(",") + 45), "base64");
  const png = head.length >= 24 && head.toString("ascii", 12, 16) === "IHDR";
  const ratio = png ? head.readUInt32BE(16) / head.readUInt32BE(20) : 1;
  const width = Math.min(LOGO_MAX.width, Math.round(LOGO_MAX.height * ratio));
  return { width, height: Math.round(width / ratio) };
}
const OBJECT_Y: Record<PosterFocus, string> = { arriba: "top", centro: "center", abajo: "bottom" };

export type PosterImageProps = {
  model: PosterModel;
  style: PosterStyle;
  photoDataUri: string;
  focus: PosterFocus;
  eventUrl: string;
  logoDataUri: string | null;
  brandLogoDataUri: string; // el logo de Rope Master
  labels: { organizer: string; signUp: string };
  textScale: number; // tamaño de letra de los datos, elegido por el organizador
  bw: boolean; // foto en blanco y negro
  titleScale: number; // y el del título
};

/** El QR como un solo trazo SVG (un cuadrito por módulo oscuro), con su margen blanco. Devuelve la imagen como data URI. */
export function qrDataUri(url: string): string {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
  const size = n + quiet * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#ffffff"/><path d="${d}" fill="${INK}"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const label = { display: "flex", fontSize: 22, fontWeight: 500, letterSpacing: 5, textTransform: "uppercase", color: MUTED } as const;

function Column({ block, big, accent, divider, compact, k }: { block: PosterBlock; big: boolean; accent: string; divider: boolean; compact: boolean; k: number }) {
  const size = Math.round((big ? (compact ? 82 : 106) : compact ? 36 : 42) * k);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1, padding: "0 14px", textAlign: "center", borderLeft: divider ? `3px solid ${LINE}` : "none" }}>
      <div style={label}>{block.label}</div>
      <div style={{ display: "flex", justifyContent: "center", fontSize: size, fontWeight: 700, lineHeight: 1.18, color: big ? accent : CREAM }}>{block.value}</div>
      {block.detail ? <div style={{ display: "flex", justifyContent: "center", fontSize: Math.round((compact ? 25 : 28) * k), lineHeight: 1.3, color: SOFT }}>{block.detail}</div> : null}
    </div>
  );
}

function Pair({ left, right, big, accent, compact, top, k }: { left: PosterBlock | null; right: PosterBlock | null; big: boolean; accent: string; compact: boolean; top: number; k: number }) {
  return (
    <div style={{ display: "flex", marginTop: top }}>
      {left ? <Column block={left} big={big} accent={accent} divider={false} compact={compact} k={k} /> : null}
      {right ? <Column block={right} big={big} accent={accent} divider={left !== null} compact={compact} k={k} /> : null}
    </div>
  );
}

// La hebilla del estilo "Rodeo": óvalos, remaches y estrellas dibujados; el texto va encima como HTML (Satori no pone fuentes en un SVG).
function Buckle({ width, height, name, kicker }: { width: number; height: number; name: PosterModel["name"]; kicker: string | null }) {
  const cx = width / 2;
  const cy = height / 2;
  const star = (x: number, size: number) => <path key={x} transform={`translate(${x - size / 2} ${height * 0.13}) scale(${size / 20})`} d="M10 0l2.5 7H20l-6 4.6 2.3 7.4L10 14.5 3.7 19 6 11.6 0 7h7.5z" fill={GOLD} />;
  return (
    <div style={{ display: "flex", position: "relative", width, height }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <ellipse cx={cx} cy={cy} rx={cx - 8} ry={cy - 8} fill="rgba(10,8,6,0.76)" stroke={GOLD} strokeWidth="6" />
        <ellipse cx={cx} cy={cy} rx={cx - 56} ry={cy - 50} fill="none" stroke={GOLD} strokeWidth="3" />
        {Array.from({ length: 48 }, (_, i) => (
          <circle key={i} cx={cx + (cx - 32) * Math.cos((i / 48) * Math.PI * 2)} cy={cy + (cy - 30) * Math.sin((i / 48) * Math.PI * 2)} r="5" fill={GOLD} />
        ))}
        {[star(cx - 46, 26), star(cx, 36), star(cx + 46, 26)]}
      </svg>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", width, height }}>
        {name.lines.map((line, i) => (
          <div key={i} style={{ display: "flex", fontFamily: "Alfa Slab One", fontSize: name.size, lineHeight: 1.12 }}>{line}</div>
        ))}
      </div>
      {kicker ? (
        <div style={{ display: "flex", position: "absolute", left: 0, width, top: height * 0.76, justifyContent: "center", fontSize: 26, fontWeight: 700, letterSpacing: 6, textTransform: "uppercase", color: GOLD }}>
          {kicker.length > 26 ? `${kicker.slice(0, 25)}…` : kicker}
        </div>
      ) : null}
    </div>
  );
}

// Foto en blanco y negro (opcional). Satori no tiene filtros CSS: se envuelve en un SVG que le quita el color.
function grayscale(photo: string, focus: PosterFocus): string {
  const align = { arriba: "xMidYMin", centro: "xMidYMid", abajo: "xMidYMax" }[focus];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${POSTER.width}" height="${POSTER.height}"><filter id="g" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/></filter><image xlink:href="${photo}" width="${POSTER.width}" height="${POSTER.height}" preserveAspectRatio="${align} slice" filter="url(#g)"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

// Datos del estilo "Rodeo": nada de columnas. La fecha en una placa dorada, el precio enorme y el resto en renglones centrados.
function RodeoData({ m, k, compact }: { m: PosterModel; k: number; compact: boolean }) {
  const px = (n: number) => Math.round(n * k);
  const diamond = () => <div style={{ display: "flex", width: 12, height: 12, background: GOLD, transform: "rotate(45deg)" }} />;
  const where = [m.place?.value, m.place?.detail].filter(Boolean).join(", ");
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 24, border: `4px solid ${GOLD}`, padding: compact ? "4px 34px" : "10px 44px", fontSize: px(compact ? 40 : 52), fontWeight: 700, letterSpacing: 3 }}>
        <div style={{ display: "flex" }}>{`${m.date.label} ${m.date.value}`.toLocaleUpperCase()}</div>
        {diamond()}
        <div style={{ display: "flex" }}>{m.date.detail}</div>
      </div>
      {m.price ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 22, marginTop: compact ? 6 : 14 }}>
          <div style={{ display: "flex", fontFamily: "Alfa Slab One", fontSize: px(compact ? 84 : 128), lineHeight: 1.25, color: GOLD }}>{m.price.value}</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", fontSize: px(compact ? 24 : 30), lineHeight: 1.25, maxWidth: 420, textAlign: "left" }}>
            <div style={{ display: "flex", fontWeight: 700, letterSpacing: 3, textTransform: "uppercase" }}>{m.price.label}</div>
            <div style={{ display: "flex", color: SOFT }}>{m.price.detail}</div>
          </div>
        </div>
      ) : null}
      {where ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 18, marginTop: compact ? 4 : 14, fontSize: px(compact ? 32 : 40), fontWeight: 700 }}>
          {diamond()}
          <div style={{ display: "flex" }}>{where}</div>
          {diamond()}
        </div>
      ) : null}
      <div style={{ display: "flex", justifyContent: "center", marginTop: 6, fontSize: px(compact ? 25 : 30), color: SOFT }}>{`${m.format.value} · ${m.format.detail}`}</div>
    </div>
  );
}

export function PosterImage({ model: m, style, photoDataUri, focus, eventUrl, logoDataUri, brandLogoDataUri, labels, textScale, titleScale, bw }: PosterImageProps) {
  const name = m.name;
  const giant = style === "gigante";
  const fierro = style === "fierro";
  const accent = giant ? GOLD : CREAM;
  const compact = m.categories.length > 0 || m.notes.length > 2;
  // Con mucho texto no hay alto para letra más grande: se topa para que nada se encime ni se corte.
  // Un título más grande necesita lugar: con mucho texto, los datos y sus separaciones se compactan en la misma medida.
  const squeeze = compact ? Math.max(0, titleScale - 1) / 0.2 : 0;
  const k = (compact ? Math.min(textScale, logoDataUri ? 1 : 1.04) : textScale) * (1 - 0.14 * squeeze);
  const gap = Math.round(26 - 18 * squeeze);
  const nameBlock = name.lines.length * name.size * 1.12;
  const buckle = {
    width: Math.min(1040, Math.round((compact ? 780 : 940) * titleScale)),
    // Crece con el nombre: siempre queda aire para las estrellas y la serie.
    height: Math.max(Math.round((compact ? 360 : logoDataUri ? 400 : 500) * titleScale), Math.round(nameBlock / 0.52)),
  };
  const ring = compact ? (logoDataUri ? 200 : 240) : logoDataUri ? 360 : 400;
  const shade = fierro
    ? compact
      ? "linear-gradient(180deg, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.55) 30%, rgba(0,0,0,0.92) 48%, #0b0b0b 100%)"
      : "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.1) 24%, rgba(0,0,0,0.2) 46%, rgba(0,0,0,0.92) 70%, #0b0b0b 100%)"
    : compact
    ? "linear-gradient(180deg, rgba(20,13,8,0.9) 0%, rgba(20,13,8,0.45) 18%, rgba(20,13,8,0.65) 30%, rgba(20,13,8,0.94) 44%, #140d08 100%)"
    : "linear-gradient(180deg, rgba(20,13,8,0.88) 0%, rgba(20,13,8,0.35) 26%, rgba(20,13,8,0) 42%, rgba(20,13,8,0.35) 55%, rgba(20,13,8,0.92) 72%, #140d08 100%)";
  const full = { position: "absolute", left: 0, top: 0, width: POSTER.width, height: POSTER.height } as const;
  return (
    <div style={{ display: "flex", position: "relative", width: POSTER.width, height: POSTER.height, background: INK, color: CREAM, fontFamily: "Oswald" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Satori dibuja <img> con data URI; next/image no aplica aquí */}
      <img src={bw ? grayscale(photoDataUri, focus) : photoDataUri} width={POSTER.width} height={POSTER.height} alt="" style={{ ...full, objectFit: "cover", objectPosition: `center ${OBJECT_Y[focus]}` }} />
      {giant ? <div style={{ display: "flex", ...full, background: "rgba(110,64,20,0.22)" }} /> : null}
      <div style={{ display: "flex", ...full, backgroundImage: shade }} />
      {giant ? <div style={{ display: "flex", position: "absolute", left: 20, top: 20, width: POSTER.width - 40, height: POSTER.height - 40, border: `3px dashed ${GOLD}`, borderRadius: 30, opacity: 0.75 }} /> : null}
      <div style={{ display: "flex", flexDirection: "column", ...full, padding: `48px ${POSTER.padX}px 44px` }}>
        {/* Sin logo: la marca al centro. Con logo: el del organizador arriba a la izquierda y la marca a la derecha, en la misma franja. */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: logoDataUri ? "space-between" : "center", height: logoDataUri ? LOGO_MAX.height : 64 }}>
          {logoDataUri ? (
            // eslint-disable-next-line @next/next/no-img-element -- Satori dibuja <img> con data URI
            <img src={logoDataUri} {...logoSize(logoDataUri)} alt="" style={{ borderRadius: 20 }} />
          ) : null}
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- igual que arriba */}
            <img src={brandLogoDataUri} width={44} height={44} alt="" style={{ borderRadius: 22 }} />
            <div style={{ display: "flex", fontSize: 20, fontWeight: 700, letterSpacing: 6 }}>ROPE MASTER</div>
          </div>
        </div>

        {fierro ? (
          <div style={{ display: "flex", justifyContent: "center", marginTop: compact ? 14 : 60 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: ring, height: ring, borderRadius: ring, border: `${Math.round(ring / 20)}px solid ${CREAM}`, background: "rgba(0,0,0,0.35)" }}>
              <div style={{ display: "flex", fontFamily: "Alfa Slab One", fontSize: Math.round(ring * (m.initials.length > 2 ? 0.28 : 0.36)) }}>{m.initials}</div>
            </div>
          </div>
        ) : giant ? (
          <div style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>
            <Buckle width={buckle.width} height={buckle.height} name={m.name} kicker={m.kicker} />
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            {m.kicker ? <div style={{ display: "flex", justifyContent: "center", marginTop: 18, fontSize: 28, fontWeight: 700, letterSpacing: 7, textTransform: "uppercase", color: SOFT }}>{m.kicker}</div> : null}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 14 }}>
              {m.name.lines.map((line, i) => (
                <div key={i} style={{ display: "flex", fontWeight: 700, fontSize: m.name.size, lineHeight: 1.12, textShadow: "0 6px 14px rgba(0,0,0,0.5)" }}>{line}</div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
          {fierro ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
              {m.kicker ? <div style={{ ...label, justifyContent: "center", marginBottom: 6 }}>{m.kicker}</div> : null}
              {name.lines.map((line, i) => (
                <div key={i} style={{ display: "flex", fontWeight: 700, fontSize: name.size, lineHeight: 1.12, letterSpacing: 3 }}>{line}</div>
              ))}
              {/* Grupos separados para que no se lea como un solo párrafo. */}
              <div style={{ display: "flex", width: 90, height: 4, background: CREAM, marginTop: compact ? 16 : 24 }} />
              <div style={{ display: "flex", marginTop: compact ? 14 : 22, fontSize: Math.round((compact ? 40 : 46) * k), fontWeight: 700, letterSpacing: 2 }}>
                {[`${m.date.label} ${m.date.value}`.toLocaleUpperCase(), m.date.detail].filter(Boolean).join("  ·  ")}
              </div>
              {m.place ? <div style={{ display: "flex", marginTop: 4, fontSize: Math.round((compact ? 29 : 34) * k), color: SOFT }}>{[m.place.value, m.place.detail].filter(Boolean).join(", ")}</div> : null}
              {m.price && m.categories.length === 0 ? (
                <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginTop: compact ? 14 : 24 }}>
                  <div style={{ display: "flex", fontSize: Math.round((compact ? 50 : 64) * k), fontWeight: 700 }}>{m.price.value}</div>
                  <div style={{ display: "flex", fontSize: Math.round(28 * k), color: SOFT }}>{m.price.detail}</div>
                </div>
              ) : null}
              <div style={{ display: "flex", justifyContent: "center", marginTop: compact ? 16 : 24, fontSize: Math.round((compact ? 24 : 28) * k), letterSpacing: 1, color: MUTED }}>{`${m.format.value} · ${m.format.detail}`}</div>
            </div>
          ) : giant ? (
            <RodeoData m={m} k={k} compact={compact} />
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
          <Pair left={m.date} right={m.price} big accent={accent} compact={compact} top={0} k={k} />
          <Pair left={m.place} right={m.format} big={false} accent={accent} compact={compact} top={compact ? gap : 34} k={k} />
            </div>
          )}

          {m.categories.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", marginTop: gap }}>
              {m.categories.map((c, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", width: 444, borderBottom: `2px solid ${LINE}`, padding: "5px 0", fontSize: Math.round(30 * k) }}>
                  <div style={{ display: "flex" }}>{c.name}</div>
                  <div style={{ display: "flex", fontWeight: 700, color: accent }}>{c.fee}</div>
                </div>
              ))}
              {m.moreCategories ? <div style={{ display: "flex", width: 944, justifyContent: "center", fontSize: 22, color: MUTED }}>{m.moreCategories}</div> : null}
            </div>
          ) : null}

          {m.notes.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", marginTop: gap }}>
              {m.notes.map((n, i) => <div key={i} style={{ display: "flex", width: 458, fontSize: Math.round(26 * k), lineHeight: 1.5, color: SOFT }}>{n}</div>)}
            </div>
          ) : null}

          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 32, marginTop: compact ? gap + 4 : 44 }}>
            <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <div style={label}>{labels.organizer}</div>
              <div style={{ display: "flex", fontSize: 34, fontWeight: 700, lineHeight: 1.25 }}>{m.organizer}</div>
              <div style={{ display: "flex", fontSize: 25, color: SOFT }}>{m.closing ?? labels.signUp}</div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- igual que arriba */}
            <img src={qrDataUri(eventUrl)} width={136} height={136} alt="" style={{ borderRadius: 8 }} />
          </div>
        </div>
      </div>
    </div>
  );
}
