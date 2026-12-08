// Demo seed for Nuterly: a nutritionist's practice that looks like a real
// workday, to show what the app is for (save the nutritionist time), not to
// exercise edge cases. For QA data with odd phones and corner cases, use seed.mjs.
//
// Run:  npm run db:seed:demo
//
// Env vars (all optional):
//   SEED_EMAIL       account to fill            (default demo@nuterly.com)
//   SEED_PASSWORD    its password               (default nuterly-demo)
//   SEED_NAME        name shown in the app and in the WhatsApp reminder
//   SEED_DEMO_PHONE  a REAL WhatsApp number given to every patient, so the
//                    "Recordatorio" button opens a chat that actually arrives
//   SEED_DAY_OFFSET  days to shift "today" (1 = running it the night before)
//
// SAFETY: it deletes and recreates the patients of that account. It refuses to
// touch an existing account the demo seed didn't create (marked in adminNotes),
// so pointing SEED_EMAIL at a real nutritionist can't wipe their data.

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const EMAIL = (process.env.SEED_EMAIL ?? "demo@nuterly.com").toLowerCase();
const PASSWORD = process.env.SEED_PASSWORD ?? "nuterly-demo";
const NAME = process.env.SEED_NAME ?? "Lic. Aridai Suárez Valencia";
const DEMO_PHONE = process.env.SEED_DEMO_PHONE?.trim() || null;
const DAY_OFFSET = Number(process.env.SEED_DAY_OFFSET ?? 0);
const MARKER = "[seed-demo]";

const DAY_MS = 24 * 60 * 60 * 1000;
const TIME_ZONE = "America/Mexico_City"; // same as lib/dates.ts (Guadalajara shares it)

// ── Dates ────────────────────────────────────────────────────────────────
// "Today" is today in Mexico shifted by SEED_DAY_OFFSET. Everything else is
// relative to it so the demo reads the same whatever day it runs.

function offsetMin(instant) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIME_ZONE, hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(instant).map((x) => [x.type, x.value])
  );
  const asIfUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return (asIfUtc - instant.getTime()) / 60000;
}

const [TY, TM, TD] = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date()).split("-").map(Number);

/** Day relative to demo-today + local time → the UTC instant to store. */
function at(days, hhmm = "10:00") {
  const [h, min] = hhmm.split(":").map(Number);
  const tentative = Date.UTC(TY, TM - 1, TD + DAY_OFFSET + days, h, min);
  return new Date(tentative - offsetMin(new Date(tentative)) * 60000);
}

/** Weekday (0 = Sunday) of a day relative to demo-today. */
function weekday(days) {
  return new Date(Date.UTC(TY, TM - 1, TD + DAY_OFFSET + days)).getUTCDay();
}

/** Calendar day `days` from demo-today, moved back to Saturday if it's a Sunday. */
function notSunday(days) {
  return weekday(days) === 0 ? days - 1 : days;
}

/** n-th working day from demo-today (Mon–Sat; negative = past). 0 is always
 *  demo-today, even on a Sunday: the demo day has to show its own agenda. */
function workday(n) {
  let d = 0;
  let left = Math.abs(n);
  const step = n < 0 ? -1 : 1;
  while (left > 0) {
    d += step;
    if (weekday(d) !== 0) left--;
  }
  return d;
}

// ── Plans ────────────────────────────────────────────────────────────────
// Hand-written templates, one per type of practice. They meet the same rules
// the AI must meet (5 meals × 5 options, options ±5% of each other, macros and
// meals adding up to the target) so the screen shows no warnings.

const OFFSETS = [0, -15, 10, -5, 10]; // averages to 0: the meal hits its target

function plan({ kcal, macros, meals, recommendations, supplements = [], warnings = [] }) {
  return {
    dailyKcalTarget: kcal,
    macros,
    meals: meals.map(([name, suggestedTime, target, options]) => ({
      name,
      suggestedTime,
      options: options.map(([description, foods], i) => ({
        description,
        foods,
        approxKcal: target + OFFSETS[i],
      })),
    })),
    generalRecommendations: recommendations,
    supplements,
    warnings,
  };
}

/** Low glycemic index, 1800 kcal: diabetes or insulin resistance in men. */
const glycemic1800 = () => plan({
  kcal: 1800,
  macros: { protein_g: 90, carbs_g: 200, fat_g: 71 },
  meals: [
    ["Desayuno", "8:00 am", 450, [
      ["Huevo a la mexicana", ["2 huevos", "jitomate, cebolla y chile libre", "2 tortillas de maíz", "1/2 taza de frijoles de la olla", "1/3 de aguacate"]],
      ["Chilaquiles horneados", ["15 totopos horneados", "salsa verde libre", "90 g de pechuga deshebrada", "2 cdas de queso fresco", "1/4 de taza de crema light"]],
      ["Avena con proteína", ["1/2 taza de avena en hojuelas", "1 taza de leche light", "1 scoop de proteína", "1 taza de fresas", "1 cda de crema de cacahuate natural"]],
      ["Molletes integrales", ["1 bolillo integral sin migajón", "1/2 taza de frijoles", "30 g de queso panela", "pico de gallo libre"]],
      ["Quesadillas con nopales", ["2 tortillas de maíz", "60 g de queso Oaxaca", "nopales asados libre", "salsa libre", "1 manzana"]],
    ]],
    ["Colación matutina", "11:00 am", 180, [
      ["Jícama y pepino con cacahuates", ["2 tazas de jícama y pepino con limón y chile", "14 cacahuates naturales"]],
      ["Manzana con almendras", ["1 manzana", "10 almendras"]],
      ["Yogur griego natural", ["3/4 de taza de yogur griego sin azúcar", "1/2 taza de frutos rojos"]],
      ["Pera con queso panela", ["1 pera", "40 g de queso panela"]],
      ["Palomitas naturales", ["3 tazas de palomitas naturales", "limón y chile en polvo"]],
    ]],
    ["Comida", "3:00 pm", 600, [
      ["Pollo asado con arroz integral", ["120 g de pechuga asada", "1/2 taza de arroz integral", "1/2 taza de frijoles", "ensalada verde libre", "1/3 de aguacate"]],
      ["Caldo de res con verduras", ["120 g de chambarete sin grasa", "calabaza, zanahoria, chayote y ejotes libre", "1/2 elote", "2 tortillas de maíz"]],
      ["Pescado zarandeado", ["150 g de filete de pescado", "1/2 taza de arroz integral", "ensalada de col y zanahoria", "2 tortillas de maíz"]],
      ["Tacos de bistec", ["120 g de bistec de res magro", "3 tortillas de maíz", "cebolla, cilantro y salsa libre", "1/2 taza de frijoles de la olla"]],
      ["Albóndigas en caldillo", ["4 albóndigas de res magra con avena", "caldillo de jitomate con verduras", "1/2 taza de arroz integral", "1 tortilla de maíz"]],
    ]],
    ["Colación vespertina", "6:00 pm", 170, [
      ["Pepino con cacahuates", ["1 pepino con limón y chile", "14 cacahuates naturales"]],
      ["Requesón con fresas", ["1/2 taza de requesón", "1 taza de fresas"]],
      ["Huevo cocido y verdura", ["1 huevo cocido", "palitos de zanahoria y apio libre", "1 cdita de aceite de oliva"]],
      ["Nueces y mandarina", ["1 mandarina", "4 mitades de nuez"]],
      ["Licuado verde", ["1 taza de leche de almendra sin azúcar", "1 taza de espinaca", "1/2 manzana verde", "1 cda de chía"]],
    ]],
    ["Cena", "8:30 pm", 400, [
      ["Tostadas de pollo", ["2 tostadas horneadas", "90 g de pollo deshebrado", "lechuga, jitomate y salsa libre", "1/4 de aguacate"]],
      ["Sopa de verduras con quesadilla", ["1 taza de sopa de verduras", "1 tortilla de maíz", "40 g de queso panela"]],
      ["Omelette de claras", ["4 claras y 1 huevo", "champiñones, espinaca y cebolla libre", "1 rebanada de pan integral"]],
      ["Ensalada de atún", ["1 lata de atún en agua", "verdura picada libre", "1 cda de mayonesa light", "6 galletas integrales"]],
      ["Tacos de nopal y queso", ["2 tortillas de maíz", "nopales asados libre", "60 g de queso panela", "salsa libre"]],
    ]],
  ],
  recommendations: [
    "Toma 2 litros de agua natural COMO MÍNIMO al día; el agua de sabor y los refrescos (aunque sean light) no cuentan.",
    "Camina 30 minutos después de la comida o la cena: ayuda a bajar la glucosa después de comer.",
    "Empieza cada comida por la verdura, después la proteína y al final el carbohidrato.",
    "Mide tu glucosa en ayunas 3 veces por semana y anótala para revisarla en tu próxima consulta.",
    "Si te quedas con hambre: verdura libre, gelatina sin azúcar o un té sin endulzar.",
    "Duerme mínimo 7 horas: dormir poco sube la glucosa del día siguiente.",
  ],
});

/** Low GI, anti-inflammatory, 1500 kcal: PCOS, prediabetes, thyroid, cholesterol. */
const hormonal1500 = () => plan({
  kcal: 1500,
  macros: { protein_g: 90, carbs_g: 150, fat_g: 60 },
  meals: [
    ["Desayuno", "8:30 am", 380, [
      ["Huevos con espinaca", ["2 huevos", "1 taza de espinaca", "1 tortilla de maíz", "1/4 de aguacate", "1/2 taza de papaya"]],
      ["Avena overnight", ["1/3 de taza de avena", "3/4 de taza de yogur griego natural", "1 cda de chía", "1/2 taza de frutos rojos"]],
      ["Tacos de requesón", ["2 tortillas de maíz", "1/2 taza de requesón", "salsa verde libre", "ensalada de nopal libre"]],
      ["Pan con aguacate y huevo", ["1 rebanada de pan integral", "1/3 de aguacate", "1 huevo pochado", "jitomate y germen libre"]],
      ["Licuado de proteína", ["1 taza de leche de almendra sin azúcar", "1 scoop de proteína", "1/2 plátano", "1 cda de crema de cacahuate natural"]],
    ]],
    ["Colación matutina", "11:30 am", 150, [
      ["Manzana con canela y nueces", ["1 manzana con canela", "4 mitades de nuez"]],
      ["Jícama con pepitas", ["1 taza de jícama con limón", "1 cda de pepitas de calabaza"]],
      ["Yogur con linaza", ["1/2 taza de yogur griego natural", "1 cda de linaza molida", "1/2 taza de fresas"]],
      ["Pepino con queso panela", ["1 pepino", "40 g de queso panela", "chile en polvo al gusto"]],
      ["Guayabas con almendras", ["2 guayabas", "6 almendras"]],
    ]],
    ["Comida", "3:00 pm", 500, [
      ["Salmón con quinoa", ["100 g de salmón", "1/2 taza de quinoa cocida", "brócoli y calabaza al vapor libre"]],
      ["Pollo en salsa verde", ["100 g de pechuga", "salsa verde casera", "1/3 de taza de arroz integral", "1/2 taza de frijoles", "ensalada libre"]],
      ["Ensalada de lentejas", ["3/4 de taza de lentejas cocidas", "60 g de queso panela", "jitomate, pepino y espinaca libre", "1 cdita de aceite de oliva"]],
      ["Fajitas de res", ["100 g de fajitas de res magra", "pimiento y cebolla asados", "2 tortillas de maíz", "1/4 de aguacate"]],
      ["Pescado a la talla", ["130 g de filete de pescado", "2 tortillas de maíz", "ensalada de col con limón", "1/2 taza de frijoles"]],
    ]],
    ["Colación vespertina", "6:30 pm", 130, [
      ["Zanahoria con hummus", ["palitos de zanahoria y pepino libre", "3 cdas de hummus"]],
      ["Fresas con chía", ["1 taza de fresas", "1 cdita de chía"]],
      ["Té y almendras", ["té de canela sin azúcar", "10 almendras"]],
      ["Edamames", ["1/2 taza de edamames con limón y sal de mar"]],
      ["Kéfir natural", ["3/4 de taza de kéfir natural", "canela al gusto"]],
    ]],
    ["Cena", "8:30 pm", 340, [
      ["Tostadas de atún", ["2 tostadas horneadas", "1/2 lata de atún en agua", "pico de gallo libre", "1/4 de aguacate"]],
      ["Crema de calabaza con pollo", ["1 taza de crema de calabaza sin crema", "60 g de pollo deshebrado", "1 tortilla de maíz"]],
      ["Ensalada tibia de pollo", ["80 g de pollo a la plancha", "espinaca y champiñones libre", "1/4 de taza de garbanzo", "1 cdita de aceite de oliva"]],
      ["Quesadillas de flor de calabaza", ["2 tortillas de maíz", "40 g de queso Oaxaca", "flor de calabaza libre", "salsa libre"]],
      ["Sándwich integral de pavo", ["2 rebanadas de pan integral", "2 rebanadas de pechuga de pavo", "jitomate, lechuga y mostaza"]],
    ]],
  ],
  recommendations: [
    "Toma 2 litros de agua natural COMO MÍNIMO al día.",
    "Cada desayuno debe llevar proteína: te mantiene con energía y sin antojos de azúcar a media mañana.",
    "Haz ejercicio de fuerza 3 veces por semana (ligas, peso corporal o pesas) y camina los demás días.",
    "Prefiere asar, hornear o cocer al vapor; usa aceite de oliva o aguacate en lugar de manteca.",
    "Si te quedas con hambre: verdura libre, gelatina sin azúcar o té de canela.",
    "Cuida tu descanso: apaga pantallas 30 minutos antes de dormir y procura 7 a 8 horas.",
  ],
});

/** Psychonutrition, 1700 kcal: no "forbidden" foods, flexible and kind wording. */
const mindful1700 = () => plan({
  kcal: 1700,
  macros: { protein_g: 80, carbs_g: 200, fat_g: 64 },
  meals: [
    ["Desayuno", "8:30 am", 420, [
      ["Chilaquiles rojos", ["15 totopos horneados", "salsa roja libre", "1 huevo estrellado", "2 cdas de queso fresco", "1/2 taza de frijoles"]],
      ["Hot cakes de avena", ["2 hot cakes de avena y plátano", "1 cda de miel", "1/2 taza de fresas", "1 vaso de leche light"]],
      ["Molletes", ["1 bolillo", "1/2 taza de frijoles", "30 g de queso manchego", "pico de gallo libre"]],
      ["Huevos rancheros", ["2 huevos", "2 tortillas de maíz", "salsa ranchera", "1/4 de aguacate"]],
      ["Pan dulce con café", ["1 concha chica", "1 café con leche light", "1 huevo cocido", "1 taza de papaya"]],
    ]],
    ["Colación matutina", "11:30 am", 170, [
      ["Fruta picada con chile", ["1 taza de mango, pepino y jícama", "limón y chile al gusto", "1 cda de cacahuates"]],
      ["Galletas con crema de cacahuate", ["4 galletas Marías", "1 cda de crema de cacahuate"]],
      ["Yogur con granola", ["3/4 de taza de yogur natural", "2 cdas de granola"]],
      ["Plátano con nueces", ["1 plátano chico", "4 mitades de nuez"]],
      ["Barrita de avena", ["1 barrita de avena y amaranto", "1 mandarina"]],
    ]],
    ["Comida", "3:00 pm", 560, [
      ["Pozole de pollo", ["1 1/2 tazas de pozole de pollo", "lechuga, rábano y orégano libre", "2 tostadas horneadas"]],
      ["Torta de milanesa al horno", ["1 bolillo sin migajón", "100 g de milanesa de pollo al horno", "lechuga, jitomate y aguacate", "1 agua fresca sin azúcar"]],
      ["Enchiladas verdes", ["3 enchiladas de pollo en salsa verde", "1 cda de crema", "ensalada libre"]],
      ["Pasta con pollo", ["1 taza de pasta cocida", "90 g de pollo", "salsa de jitomate casera", "ensalada verde"]],
      ["Carne en su jugo", ["1 taza de carne en su jugo", "1/2 taza de frijoles", "2 tortillas de maíz", "cebolla y cilantro libre"]],
    ]],
    ["Colación vespertina", "6:00 pm", 160, [
      ["Palomitas naturales", ["3 tazas de palomitas naturales"]],
      ["Chocolate oscuro con almendras", ["2 cuadritos de chocolate oscuro", "6 almendras"]],
      ["Elote en vaso", ["1/2 taza de esquite", "limón y chile al gusto"]],
      ["Fruta con queso", ["1 manzana", "30 g de queso panela"]],
      ["Licuado chico", ["1 taza de leche light", "1/2 plátano"]],
    ]],
    ["Cena", "8:30 pm", 390, [
      ["Tacos de frijol con queso", ["2 tortillas de maíz", "1/2 taza de frijoles", "30 g de queso fresco", "salsa libre"]],
      ["Sándwich de pollo", ["2 rebanadas de pan integral", "70 g de pollo", "aguacate, jitomate y lechuga"]],
      ["Cereal con leche", ["1 taza de cereal integral", "1 taza de leche light", "1/2 plátano"]],
      ["Sopes de nopal", ["2 sopes chicos", "nopales y salsa libre", "2 cdas de queso fresco"]],
      ["Quesadillas con champiñones", ["2 tortillas de maíz", "40 g de queso Oaxaca", "champiñones libre"]],
    ]],
  ],
  recommendations: [
    "Ningún alimento está prohibido: este plan es una guía, no una regla. Si un día comes distinto, retoma en la siguiente comida sin culpa.",
    "Come sentada y sin pantallas cuando puedas; date al menos 20 minutos por comida.",
    "Antes de comer, pregúntate del 1 al 10 qué tanta hambre tienes; anótalo en tu registro para platicarlo en consulta.",
    "Toma 2 litros de agua natural al día, repartidos en la jornada.",
    "Muévete de una forma que disfrutes: caminar, bailar o yoga, 30 minutos la mayoría de los días.",
  ],
});

/** Vegetarian (lacto-ovo), 1700 kcal. */
const vegetarian1700 = () => plan({
  kcal: 1700,
  macros: { protein_g: 75, carbs_g: 215, fat_g: 60 },
  meals: [
    ["Desayuno", "8:00 am", 420, [
      ["Huevos con nopales", ["2 huevos", "nopales asados libre", "2 tortillas de maíz", "1/2 taza de frijoles"]],
      ["Avena con proteína", ["1/2 taza de avena", "1 taza de leche light", "1 scoop de proteína vegetal", "1/2 plátano"]],
      ["Chilaquiles con huevo", ["15 totopos horneados", "salsa verde", "1 huevo", "2 cdas de queso fresco"]],
      ["Tostadas de requesón", ["2 tostadas horneadas", "1/2 taza de requesón", "aguacate y salsa"]],
      ["Yogur con granola y fruta", ["1 taza de yogur griego natural", "1/4 de taza de granola", "1 taza de fruta picada"]],
    ]],
    ["Colación matutina", "11:00 am", 170, [
      ["Hummus con verdura", ["1/4 de taza de hummus", "zanahoria y pepino libre"]],
      ["Manzana con crema de cacahuate", ["1 manzana", "1 cda de crema de cacahuate"]],
      ["Edamames", ["3/4 de taza de edamames"]],
      ["Queso panela con fruta", ["50 g de queso panela", "1 taza de melón"]],
      ["Mezcla de semillas", ["2 cdas de pepitas y girasol", "1 mandarina"]],
    ]],
    ["Comida", "2:30 pm", 560, [
      ["Bowl de lentejas", ["1 taza de lentejas", "1/2 taza de arroz integral", "verduras asadas libre", "1/4 de aguacate"]],
      ["Tacos de champiñón al pastor", ["3 tortillas de maíz", "champiñones al pastor", "piña, cebolla y cilantro", "1/2 taza de frijoles"]],
      ["Enfrijoladas con queso", ["3 enfrijoladas", "40 g de queso fresco", "ensalada libre"]],
      ["Tortitas de garbanzo", ["3 tortitas de garbanzo al horno", "ensalada de col", "1/2 taza de arroz"]],
      ["Pasta con tofu", ["1 taza de pasta integral", "100 g de tofu firme", "salsa de jitomate y verduras"]],
    ]],
    ["Colación vespertina", "6:00 pm", 160, [
      ["Yogur con chía", ["3/4 de taza de yogur natural", "1 cda de chía"]],
      ["Palomitas con levadura", ["3 tazas de palomitas", "1 cda de levadura nutricional"]],
      ["Pera con nueces", ["1 pera", "4 mitades de nuez"]],
      ["Licuado de cacao", ["1 taza de leche de soya", "1 cda de cacao", "1/2 plátano"]],
      ["Jícama con cacahuates", ["1 taza de jícama", "14 cacahuates"]],
    ]],
    ["Cena", "8:30 pm", 390, [
      ["Quesadillas de flor de calabaza", ["2 tortillas de maíz", "50 g de queso Oaxaca", "flor de calabaza libre"]],
      ["Omelette de verduras", ["2 huevos", "espinaca, champiñón y pimiento", "1 rebanada de pan integral"]],
      ["Sopa de lentejas", ["1 taza de sopa de lentejas", "1 tostada horneada", "30 g de queso fresco"]],
      ["Sándwich de huevo", ["2 rebanadas de pan integral", "1 huevo cocido", "aguacate, jitomate y lechuga"]],
      ["Tofu a la mexicana", ["100 g de tofu", "jitomate, cebolla y chile", "2 tortillas de maíz"]],
    ]],
  ],
  recommendations: [
    "Incluye una leguminosa (frijol, lenteja, garbanzo o soya) en al menos dos comidas del día.",
    "Acompaña las leguminosas con vitamina C (limón, guayaba, jitomate) para absorber mejor el hierro.",
    "Toma 2 litros de agua natural COMO MÍNIMO al día.",
    "Haz ejercicio de fuerza 2 a 3 veces por semana.",
    "Si te quedas con hambre: verdura libre o gelatina sin azúcar.",
  ],
  supplements: [{ item: "Vitamina B12", timing: "después del desayuno, 3 veces por semana" }],
});

/** Same template with patient-specific warnings, supplements or extra advice. */
function personalize(p, { warnings = [], supplements, extra = [] } = {}) {
  return {
    ...p,
    warnings,
    supplements: supplements ?? p.supplements,
    generalRecommendations: [...p.generalRecommendations, ...extra].slice(0, 6),
  };
}

// ── The practice ─────────────────────────────────────────────────────────
// c: consultations, oldest first. d = days ago, or w = working days ago for the
// recent ones (so they match their past appointment). plan: "approved" | "draft" | none.
// Every patient's story shows progress: the chart is the payoff of the
// follow-up, and what the nutritionist would otherwise rebuild by hand in Excel.

const PATIENTS = [
  {
    name: "Roberto Hernández Gil", gender: "MALE", age: 58, email: "roberto.hdz@example.com",
    notes: "Diabetes tipo 2 desde hace 6 años, con metformina. Hipertensión controlada. Su esposa cocina; vino con ella a la primera consulta.",
    goals: "Mejorar control de glucosa y bajar de peso de forma sostenible",
    restrictions: "Diabetes tipo 2 (metformina 850 mg), hipertensión arterial",
    template: glycemic1800,
    tweak: { warnings: ["Paciente con diabetes tipo 2 en tratamiento con metformina: revisar con su médico si hay cambios de medicamento."], extra: ["Reduce la sal: sazona con limón, ajo y hierbas; evita consomés en polvo y embutidos."] },
    c: [
      { d: 168, weight: 97.0, height: 172, waist: 112, hip: 108, arm: 35, bodyFat: 33.5, plan: "approved" },
      { d: 140, weight: 95.1, height: 172, waist: 109.5, hip: 106.5, arm: 34.5, bodyFat: 32.6, plan: "approved" },
      { d: 112, weight: 93.6, height: 172, waist: 107, hip: 105, arm: 34.5, bodyFat: 31.8, plan: "approved" },
      { d: 84, weight: 92.8, height: 172, waist: 106, hip: 104.5, arm: 34, bodyFat: 31.2, plan: "approved" },
      { d: 56, weight: 91.0, height: 172, waist: 104, hip: 103, arm: 34, bodyFat: 30.4, plan: "approved" },
      { d: 28, weight: 89.6, height: 172, waist: 102, hip: 102, arm: 33.5, bodyFat: 29.6, plan: "approved" },
    ],
  },
  {
    name: "Daniela Ortiz Campos", gender: "FEMALE", age: 29, email: "dani.ortiz@example.com",
    notes: "SOP diagnosticado hace 2 años. Ciclos irregulares. Prefiere consulta online por su horario de trabajo.",
    goals: "Regular ciclo menstrual y reducir resistencia a la insulina",
    restrictions: "Síndrome de ovario poliquístico, resistencia a la insulina",
    template: hormonal1500,
    tweak: { supplements: [{ item: "Inositol", timing: "en ayunas" }, { item: "Omega 3", timing: "después de la comida" }] },
    c: [
      { d: 120, weight: 74.5, height: 163, waist: 88, hip: 106, arm: 30, bodyFat: 36, plan: "approved" },
      { d: 90, weight: 73.0, height: 163, waist: 86, hip: 104.5, arm: 29.5, bodyFat: 35, plan: "approved" },
      { d: 60, weight: 71.8, height: 163, waist: 84, hip: 103, arm: 29.5, bodyFat: 34.1, plan: "approved" },
      { d: 30, weight: 70.4, height: 163, waist: 82, hip: 102, arm: 29, bodyFat: 33.2, plan: "approved" },
    ],
  },
  {
    name: "Andrés Villalobos Ruiz", gender: "MALE", age: 36, email: "andres.villalobos@example.com",
    notes: "Trabajo de oficina, come fuera entre semana. Juega fútbol los domingos.",
    goals: "Pérdida de grasa conservando masa muscular",
    restrictions: "Sin restricciones",
    template: glycemic1800,
    c: [
      { d: 150, weight: 98.2, height: 178, waist: 104, hip: 108, arm: 36, bodyFat: 30, plan: "approved" },
      { d: 120, weight: 95.9, height: 178, waist: 101, hip: 106, arm: 36, bodyFat: 28.6, plan: "approved" },
      { d: 90, weight: 93.4, height: 178, waist: 98.5, hip: 104.5, arm: 35.5, bodyFat: 27.1, plan: "approved" },
      { d: 60, weight: 91.8, height: 178, waist: 96, hip: 103, arm: 35.5, bodyFat: 26, plan: "approved" },
      { d: 21, weight: 89.5, height: 178, waist: 93.5, hip: 101.5, arm: 35.5, bodyFat: 24.7, plan: "approved" },
    ],
  },
  {
    name: "Fernanda Ruiz Delgado", gender: "FEMALE", age: 33, email: "fer.ruizd@example.com",
    notes: "Viene por atracones nocturnos. Lleva terapia psicológica en paralelo. No pesarla en cada consulta si no lo pide.",
    goals: "Mejorar relación con la comida y reducir episodios de atracón",
    restrictions: "Antecedente de atracones; evitar lenguaje restrictivo",
    template: mindful1700,
    tweak: { warnings: ["Antecedente de atracones: plan flexible, sin conteo de calorías visible para la paciente. Coordinar con su psicóloga."] },
    c: [
      { d: 95, weight: 72.0, height: 162, waist: 84, bodyFat: 34, plan: "approved" },
      { d: 63, weight: 71.6, height: 162, waist: 83, bodyFat: 33.6, plan: "approved" },
      { d: 35, weight: 71.0, height: 162, waist: 82, bodyFat: 33.1, plan: "approved" },
    ],
  },
  {
    name: "Patricia Medina Ríos", gender: "FEMALE", age: 47, email: "paty.medina@example.com",
    notes: "Prediabetes detectada en estudios de la empresa (HbA1c 6.1%). Muy motivada.",
    goals: "Revertir prediabetes y bajar cintura",
    restrictions: "Prediabetes, intolerancia a la lactosa",
    template: hormonal1500,
    tweak: { warnings: ["Intolerancia a la lactosa: usar yogur y leche deslactosados en las opciones que los incluyen."] },
    c: [
      { d: 75, weight: 79.0, height: 160, waist: 96, hip: 110, bodyFat: 39, plan: "approved" },
      { d: 45, weight: 77.2, height: 160, waist: 93.5, hip: 108.5, bodyFat: 38, plan: "approved" },
      { d: 14, weight: 75.9, height: 160, waist: 91, hip: 107, bodyFat: 37.1, plan: "approved" },
    ],
  },
  {
    name: "Mariana Castillo Peña", gender: "FEMALE", age: 41, email: "mariana.castillo@example.com",
    notes: "Hipotiroidismo con levotiroxina. Refiere cansancio por las tardes.",
    goals: "Recuperar energía y bajar de peso",
    restrictions: "Hipotiroidismo (levotiroxina en ayunas)",
    template: hormonal1500,
    tweak: { warnings: ["Toma levotiroxina: el desayuno debe ser 30–60 min después del medicamento."], supplements: [{ item: "Selenio", timing: "después de la comida" }] },
    c: [
      { d: 50, weight: 70.2, height: 158, waist: 86, hip: 103, bodyFat: 36 },
      { d: 19, weight: 68.9, height: 158, waist: 84.5, hip: 102, bodyFat: 35.2, plan: "approved" },
    ],
  },
  {
    name: "Sergio Ramos Lozano", gender: "MALE", age: 31, email: "sergio.ramos@example.com",
    notes: "Entrena fuerza 5 días por la tarde.",
    goals: "Recomposición corporal: ganar músculo sin subir grasa",
    restrictions: "Sin restricciones",
    example: "recomposition",
    c: [
      { d: 70, weight: 80.0, height: 176, waist: 84, hip: 99, arm: 36.5, bodyFat: 18 },
      { d: 25, weight: 80.8, height: 176, waist: 83.5, hip: 99, arm: 37.5, bodyFat: 17, plan: "approved" },
    ],
  },
  // ── Recent: what fills "this month" and "plans to approve" ──
  {
    name: "Gabriela Ibarra Soto", gender: "FEMALE", age: 50, email: "gaby.ibarra@example.com",
    notes: "Perimenopausia: bochornos y aumento de peso en abdomen en el último año.",
    goals: "Controlar peso en perimenopausia y mejorar sueño",
    restrictions: "Perimenopausia, colesterol LDL limítrofe",
    template: mindful1700,
    tweak: { supplements: [{ item: "Magnesio", timing: "antes de dormir" }], extra: [] },
    created: 40,
    c: [
      { d: 38, weight: 71.5, height: 158, waist: 92, hip: 105, bodyFat: 38 },
      { w: -3, weight: 70.6, height: 158, waist: 90.5, hip: 104, bodyFat: 37.4, plan: "draft" },
    ],
  },
  {
    name: "Luis Alberto Navarro", gender: "MALE", age: 52, email: "luisnavarro@example.com",
    notes: "Diagnóstico reciente de diabetes tipo 2 (hace 1 mes). Lo refirió su médico internista.",
    goals: "Aprender a comer con diabetes y bajar glucosa",
    restrictions: "Diabetes tipo 2 de diagnóstico reciente",
    template: glycemic1800,
    tweak: { warnings: ["Diagnóstico reciente de diabetes: confirmar si ya tiene tratamiento farmacológico antes de aprobar."] },
    createdW: -2,
    c: [{ w: -2, weight: 88.4, height: 170, waist: 105, bodyFat: 31, plan: "draft" }],
  },
  {
    name: "Jimena Torres Aguilar", gender: "FEMALE", age: 24, email: "jime.torres@example.com",
    notes: "Vegetariana desde hace 3 años. Estudiante, corre 3 veces por semana.",
    goals: "Asegurar buena nutrición vegetariana y mejorar rendimiento al correr",
    restrictions: "Vegetariana (come huevo y lácteos)",
    template: vegetarian1700,
    createdW: -5,
    c: [{ w: -4, weight: 57.5, height: 161, waist: 70, hip: 94, bodyFat: 25, plan: "approved" }],
  },
  {
    // Consultation captured yesterday, plan not generated yet: the backup for
    // generating a plan live if the new patient of the day isn't used.
    name: "Claudia Esparza Morales", gender: "FEMALE", age: 45, email: "claudia.esparza@example.com",
    notes: "Colesterol total 245 mg/dL en su último estudio. Su médico le dio 3 meses antes de medicar.",
    goals: "Bajar colesterol y perder 5 kg",
    restrictions: "Colesterol alto; no le gusta el pescado",
    createdW: -1,
    c: [{ w: -1, weight: 76.3, height: 164, waist: 89, hip: 106, bodyFat: 36.5 }],
  },
  {
    // Booked through WhatsApp, first visit today: the live demo starts here
    // (capture the consultation → generate → approve → PDF).
    name: "Karla Mendoza Fuentes", gender: "FEMALE", age: 38, email: "karla.mendoza@example.com",
    notes: "Agendó por WhatsApp desde la página. Primera consulta.",
    createdW: -4,
    c: [],
  },
];

// Fake but well-formed Guadalajara numbers (33): the WhatsApp button stays
// enabled. With SEED_DEMO_PHONE every patient gets that real number instead.
const fakePhone = (i) => `33 1000 ${String(1000 + i).slice(-4)}`;

// Appointments. w = working day from today (negative = past), Mon–Sat.
// Tomorrow's are the ones to send reminders to; today's is the live demo.
const APPOINTMENTS = [
  // Today
  { p: "Roberto Hernández Gil", w: 0, time: "09:00", dur: 45, status: "CONFIRMED", notes: "Seguimiento mensual" },
  { p: "Karla Mendoza Fuentes", w: 0, time: "10:30", dur: 60, status: "CONFIRMED", notes: "Primera consulta · agendó por WhatsApp" },
  { p: "Daniela Ortiz Campos", w: 0, time: "13:00", dur: 45, status: "SCHEDULED", notes: "Online (videollamada)" },
  { p: "Fernanda Ruiz Delgado", w: 0, time: "17:00", dur: 60, status: "SCHEDULED", notes: "Seguimiento de psiconutrición" },
  // Tomorrow: the day-before reminders
  { p: "Andrés Villalobos Ruiz", w: 1, time: "08:30", dur: 45, status: "SCHEDULED", notes: "Seguimiento" },
  { p: "Patricia Medina Ríos", w: 1, time: "11:00", dur: 45, status: "SCHEDULED", notes: "Trae estudios de laboratorio" },
  { p: "Mariana Castillo Peña", w: 1, time: "16:00", dur: 45, status: "SCHEDULED", notes: "Online (videollamada)" },
  { p: "Gabriela Ibarra Soto", w: 1, time: "18:00", dur: 45, status: "SCHEDULED", notes: "Entrega de plan" },
  // Rest of the coming two weeks
  { p: "Luis Alberto Navarro", w: 2, time: "10:00", dur: 45, status: "SCHEDULED", notes: "Entrega de plan" },
  { p: "Claudia Esparza Morales", w: 2, time: "12:30", dur: 45, status: "CONFIRMED", notes: "Entrega de plan" },
  { p: "Jimena Torres Aguilar", w: 3, time: "17:30", dur: 45, status: "SCHEDULED" },
  { p: "Sergio Ramos Lozano", w: 4, time: "19:00", dur: 45, status: "SCHEDULED", notes: "Después de entrenar" },
  { p: "Roberto Hernández Gil", w: 20, time: "09:00", dur: 45, status: "SCHEDULED" },
  { p: "Daniela Ortiz Campos", w: 21, time: "13:00", dur: 45, status: "SCHEDULED", notes: "Online (videollamada)" },
  { p: "Fernanda Ruiz Delgado", w: 8, time: "17:00", dur: 60, status: "SCHEDULED" },
  { p: "Patricia Medina Ríos", w: 12, time: "11:00", dur: 45, status: "SCHEDULED" },
  // Past
  { p: "Gabriela Ibarra Soto", w: -3, time: "18:00", dur: 60, status: "COMPLETED" },
  { p: "Luis Alberto Navarro", w: -2, time: "10:00", dur: 60, status: "COMPLETED", notes: "Primera consulta" },
  { p: "Claudia Esparza Morales", w: -1, time: "12:30", dur: 60, status: "COMPLETED", notes: "Primera consulta" },
  { p: "Jimena Torres Aguilar", w: -4, time: "17:30", dur: 60, status: "COMPLETED", notes: "Primera consulta" },
  { p: "Patricia Medina Ríos", w: -12, time: "11:00", dur: 45, status: "COMPLETED" },
  { p: "Sergio Ramos Lozano", w: -5, time: "19:00", dur: 45, status: "CANCELLED", notes: "Reagendó por trabajo" },
];

const PROMPT_STYLE = `Enfoque de psiconutrición: lenguaje amable y sin culpa; evito palabras como "prohibido", "dieta" o "trampa".
Uso alimentos que se consiguen en Guadalajara y platillos de casa (caldos, tacos, tortas, pozole), con medidas caseras.
En pacientes con diabetes o resistencia a la insulina priorizo carbohidratos de bajo índice glucémico, siempre acompañados de proteína y fibra, y recuerdo el automonitoreo de glucosa.
En salud hormonal (SOP, tiroides, perimenopausia) incluyo proteína en el desayuno y grasas saludables.`;

async function main() {
  // ── Account (with the safety check) ──
  const existing = await prisma.user.findUnique({ where: { email: EMAIL } });
  if (existing && !existing.adminNotes?.includes(MARKER)) {
    throw new Error(
      `${EMAIL} ya existe y no la creó el seed de demo. No se toca para no borrar pacientes reales. ` +
      `Usa otro SEED_EMAIL.`
    );
  }

  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const profile = {
    name: NAME,
    passwordHash,
    tier: "UNLIMITED", // no quota banner during the demo
    promptStyle: PROMPT_STYLE,
    adminNotes: `${MARKER} Cuenta de demostración generada por prisma/seed-demo.mjs`,
  };
  const user = existing
    ? await prisma.user.update({ where: { id: existing.id }, data: profile })
    : await prisma.user.create({ data: { email: EMAIL, ...profile } });

  await prisma.patient.deleteMany({ where: { userId: user.id } }); // cascades
  await prisma.featureRequest.deleteMany({ where: { userId: user.id } });

  // Real examples digitized in the repo, for the strength-training patient
  const { default: recomposition } = await import(
    "../lib/ai/prompts/examples/plan-strength-recomposition.json",
    { with: { type: "json" } }
  );

  // ── Patients and consultations ──
  const idByName = new Map();
  let consultations = 0;
  for (const [i, p] of PATIENTS.entries()) {
    const visitDay = (c) => (c.w !== undefined ? workday(c.w) : notSunday(-c.d));
    // Age exactly p.age today: p.age years plus up to ~10 months
    const birthDate = at(-Math.round(p.age * 365.25) - ((i * 47) % 300), "12:00");
    const createdDay =
      p.createdW !== undefined ? workday(p.createdW)
      : p.created !== undefined ? notSunday(-p.created)
      : visitDay(p.c[0]) - 2;
    const createdAt = at(createdDay, "09:00");

    const patient = await prisma.patient.create({
      data: {
        userId: user.id,
        name: p.name,
        birthDate,
        gender: p.gender,
        email: p.email,
        phone: DEMO_PHONE ?? fakePhone(i),
        notes: p.notes,
        consentAt: createdAt,
        createdAt,
      },
    });
    idByName.set(p.name, patient.id);

    for (const c of p.c) {
      let mealPlan = null;
      if (c.plan) {
        mealPlan = p.example === "recomposition"
          ? structuredClone(recomposition)
          : personalize(p.template(), p.tweak);
      }
      const createdAt = at(visitDay(c), "11:00");
      await prisma.consultation.create({
        data: {
          userId: user.id,
          patientId: patient.id,
          weight: c.weight,
          height: c.height,
          waist: c.waist ?? null,
          hip: c.hip ?? null,
          arm: c.arm ?? null,
          bodyFatPct: c.bodyFat ?? null,
          goals: p.goals,
          restrictions: p.restrictions,
          generatedPlan: mealPlan ?? undefined,
          finalPlan: mealPlan ?? undefined,
          promptVersion: mealPlan ? "plan-v3" : null,
          aiModel: mealPlan ? "seed-demo" : null,
          generationCount: mealPlan ? 1 : 0,
          approvedAt: c.plan === "approved" ? new Date(createdAt.getTime() + 40 * 60000) : null,
          createdAt,
        },
      });
      consultations++;
    }
  }

  // ── Agenda ──
  for (const a of APPOINTMENTS) {
    await prisma.appointment.create({
      data: {
        userId: user.id,
        patientId: idByName.get(a.p),
        startsAt: at(workday(a.w), a.time),
        durationMin: a.dur,
        status: a.status,
        notes: a.notes ?? null,
        createdAt: at(Math.min(workday(a.w), 0) - 7, "12:00"),
      },
    });
  }

  const today = at(0, "12:00").toLocaleDateString("es-MX", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long" });
  console.log("\n✅ Demo lista");
  console.log(`   Cuenta: ${EMAIL} · contraseña: ${PASSWORD} · nombre: ${NAME}`);
  console.log(`   "Hoy" para la demo: ${today}`);
  console.log(`   ${PATIENTS.length} pacientes · ${consultations} consultas · ${APPOINTMENTS.length} citas`);
  console.log(
    DEMO_PHONE
      ? `   Recordatorios de WhatsApp → ${DEMO_PHONE} (todos los pacientes)`
      : "   ⚠️  Sin SEED_DEMO_PHONE: los teléfonos son ficticios y el recordatorio no llegará a nadie."
  );
  console.log("");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
