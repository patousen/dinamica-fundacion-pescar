![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![SVG](https://img.shields.io/badge/SVG-FFB13B?style=for-the-badge&logo=svg&logoColor=black)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-222222?style=for-the-badge&logo=githubpages&logoColor=white)

# Escala Argentina

Juego web interactivo de estimación visual de proporciones reales. El jugador debe escalar siluetas de monumentos, fauna y geografía argentina frente a referencias cotidianas a lo largo de 5 rondas (más una partida bonus opcional).

**Demo en vivo:** [patousen.github.io/dinamica-fundacion-pescar](https://patousen.github.io/dinamica-fundacion-pescar/)

---

## Contexto y uso real

Desarrollado e implementado como actividad grupal en vivo para **Fundación Pescar** (15/12/2026), donde **33 participantes** compitieron en simultáneo en tiempo real.

Una vez finalizado el evento, el ranking oficial fue exportado a un snapshot estático para mantener el juego 100% funcional en GitHub Pages sin consumo de infraestructura activa.

---

## Arquitectura y decisiones técnicas

* **Frontend estático (HTML5, CSS3, Vanilla JS, SVG):**
  * Manipulación interactiva de escala mediante **Pointer Events** (soporte unificado para mouse y pantallas táctiles).
  * Ilustraciones vectoriales personalizadas (incluyendo el *Carnotaurus* en SVG) y diseño responsivo con paleta oscura.
  * Desplegado con entrega continua en **GitHub Pages**.

* **Backend serverless en vivo (Supabase / PostgreSQL + Edge Functions):**
  * **Seguridad en base de datos:** Tabla `leaderboard` en PostgreSQL protegida mediante *Row Level Security* (RLS) y permisos por rol (`GRANT`/`REVOKE`), bloqueando escrituras directas desde el cliente (`anon`).
  * **Persistencia controlada:** Envío y actualización de puntajes canalizados a través de una **Edge Function** (`submit-score`) ejecutada con `service_role`.
  * **Identificación sin fricción:** Asignación automática de UUID en `localStorage` para registrar y actualizar puntajes en vivo sin obligar a los participantes a crear cuenta o contraseña.

* **Estrategia de archivo (Post-evento):**
  * Exportación de los 33 registros finales a `data/leaderboard-archive.json` para conservar la tabla histórica con buscador por nombre y detección automática de posición, permitiendo pausar el backend de Supabase con costo de mantenimiento cero.

---

## Estructura del proyecto

```text
├── index.html                        # Estructura principal y vista del ranking
├── css/
│   └── styles.css                    # Estilos, layout responsivo y tabla sticky
├── js/
│   └── leaderboard.js                # Carga del ranking, cálculo de posición y buscador
├── data/
│   └── leaderboard-archive.json      # Snapshot oficial de los 33 participantes
└── supabase/
    └── functions/
        └── submit-score/
            └── index.ts              # Edge Function para validación y escritura segura
