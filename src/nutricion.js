/**
 * nutricion.js — Cálculo de calorías y macros (funciones puras, sin DOM).
 * Fórmula: Mifflin-St Jeor (1990).
 */

export const FACTORES_ACTIVIDAD = {
  sedentario: 1.2,
  ligero: 1.375,
  moderado: 1.55,
  alto: 1.725,
  muyAlto: 1.9
};

export const AJUSTE_OBJETIVO = {
  perder: -0.20,
  mantener: 0,
  ganar: 0.10
};

const PROTEINA_G_KG = { perder: 2.0, mantener: 1.6, ganar: 1.8 };
const GRASA_PCT = { perder: 0.28, mantener: 0.30, ganar: 0.25 };
const KCAL_MIN = { hombre: 1500, mujer: 1200, otro: 1350 };
const KCAL_G = { proteina: 4, carbos: 4, grasa: 9 };

/** Valida el perfil; devuelve lista de errores (vacía si es válido). */
export function validarPerfil(p) {
  const errores = [];
  if (!(p.edad >= 14 && p.edad <= 100)) errores.push('La edad debe estar entre 14 y 100 años.');
  if (!(p.peso >= 30 && p.peso <= 300)) errores.push('El peso debe estar entre 30 y 300 kg.');
  if (!(p.altura >= 120 && p.altura <= 230)) errores.push('La altura debe estar entre 120 y 230 cm.');
  if (!['hombre', 'mujer', 'otro'].includes(p.sexo)) errores.push('Selecciona el sexo.');
  if (!(p.actividad in FACTORES_ACTIVIDAD)) errores.push('Selecciona el nivel de actividad.');
  if (!(p.objetivo in AJUSTE_OBJETIVO)) errores.push('Selecciona un objetivo.');
  return errores;
}

/** Tasa metabólica basal (kcal/día). "otro" usa la media de ambas constantes. */
export function calcularTMB({ sexo, peso, altura, edad }) {
  const base = 10 * peso + 6.25 * altura - 5 * edad;
  const constante = sexo === 'hombre' ? 5 : sexo === 'mujer' ? -161 : -78;
  return base + constante;
}

/** Gasto energético diario total (TDEE). */
export function calcularGET(perfil) {
  return calcularTMB(perfil) * FACTORES_ACTIVIDAD[perfil.actividad];
}

/** Calorías objetivo, aplicando ajuste y suelo de seguridad. */
export function calcularCaloriasObjetivo(perfil) {
  const get = calcularGET(perfil);
  const objetivo = get * (1 + AJUSTE_OBJETIVO[perfil.objetivo]);
  return Math.round(Math.max(objetivo, KCAL_MIN[perfil.sexo] ?? 1350));
}

/** Reparto de macros en gramos y porcentajes. */
export function calcularMacros(perfil, kcal = calcularCaloriasObjetivo(perfil)) {
  let proteina = Math.round(PROTEINA_G_KG[perfil.objetivo] * perfil.peso);
  let grasa = Math.round((kcal * GRASA_PCT[perfil.objetivo]) / KCAL_G.grasa);
  let carbos = Math.round((kcal - proteina * KCAL_G.proteina - grasa * KCAL_G.grasa) / KCAL_G.carbos);
  if (carbos < 50) carbos = 50;
  const pct = (g, k) => Math.round((g * k * 100) / kcal);
  return {
    proteina, grasa, carbos,
    pct: {
      proteina: pct(proteina, KCAL_G.proteina),
      grasa: pct(grasa, KCAL_G.grasa),
      carbos: pct(carbos, KCAL_G.carbos)
    }
  };
}

/** Ventana de ayuno intermitente y horarios de comidas. */
export function calcularVentanaAyuno(protocolo, primeraComida = '13:00', comidasDeseadas = 3) {
  if (!protocolo || protocolo === 'ninguno') {
    return { activo: false, comidas: comidasDeseadas };
  }
  const horasComer = 24 - parseInt(protocolo.split(':')[0], 10);
  const [h, m] = primeraComida.split(':').map(Number);
  const inicio = h * 60 + m;
  const fin = (inicio + horasComer * 60) % (24 * 60);
  const fmt = (min) =>
    `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const maxComidas = horasComer <= 6 ? 2 : horasComer <= 8 ? 3 : 4;
  const comidas = Math.min(comidasDeseadas, maxComidas);
  const horarios = [];
  for (let i = 0; i < comidas; i++) {
    const t = comidas === 1 ? inicio : inicio + Math.round((i * (horasComer * 60 - 60)) / (comidas - 1));
    horarios.push(fmt(t % (24 * 60)));
  }
  return { activo: true, protocolo, ventana: { inicio: fmt(inicio), fin: fmt(fin) }, comidas, horarios };
}

/** Calcula todo de una vez para la interfaz. */
export function calcularObjetivos(perfil) {
  const kcal = calcularCaloriasObjetivo(perfil);
  return {
    tmb: Math.round(calcularTMB(perfil)),
    get: Math.round(calcularGET(perfil)),
    kcal,
    macros: calcularMacros(perfil, kcal),
    ayuno: calcularVentanaAyuno(perfil.ayuno, perfil.primeraComida, perfil.comidasDia)
  };
}
