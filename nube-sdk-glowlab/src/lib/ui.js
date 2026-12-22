import { box, button, column, field, image, keyframes, link, row, sideScroll, styled, txt } from "@tiendanube/nube-sdk-ui";

// CSS de cada componente: `css` acepta media queries, :hover y @keyframes.
// El SDK borra los @keyframes escritos a mano (los nombres son globales): se pasan por su helper, que les da
// un nombre unico, y se reemplaza ese nombre en `animation`.
const KEYFRAMES = /@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})+)\}/;
const made = new Map();
function template(css) {
	const m = KEYFRAMES.exec(css);
	if (!m) return [[css]];
	if (!made.has(m[0])) made.set(m[0], keyframes([m[2]]));
	const [before, after] = css.replace(m[0], "").split(`animation:${m[1]} `);
	return [[`${before}animation:`, ` ${after}`], made.get(m[0])];
}
const make = (component) => (props, css) => (css ? styled(component)(...template(css))(props) : component(props));

export const Box = make(box);
export const Col = make(column);
export const Row = make(row);
export const Txt = make(txt);
export const Img = make(image);
export const Link = make(link);
export const Btn = make(button);
export const Field = make(field);
export const Scroll = make(sideScroll);

export const MOBILE = "@media (max-width:767px)";
export const DESKTOP = "@media (min-width:768px)";

export const closeButton = (onClick, color, css = "") =>
	Btn({ ariaLabel: "Cerrar", variant: "transparent", onClick, children: "×" },
		`background:transparent;border:0;color:${color};font-size:22px;line-height:1;width:32px;height:32px;min-width:0;padding:0;cursor:pointer;opacity:.75;${css}`);
