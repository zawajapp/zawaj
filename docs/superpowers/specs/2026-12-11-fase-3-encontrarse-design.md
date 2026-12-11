# Zawaj · Fase 3 — Encontrarse

Diseño base: `2026-12-09-zawaj-design.md` (§6.3 bis, §6.4, §6.5). Fase 2: `2026-12-11-fase-2-perfil-fotos-design.md`. Este documento concreta la fase 3 y manda sobre ellos donde difieran.

## 1. Para qué

Que los miembros verificados puedan encontrarse con seriedad:
- ver perfiles;
- pedir una presentación con un mensaje escrito;
- cuando los dos quieren, abrir el álbum completo del otro.

Es el paso previo al chat (fase 4). Nada de deslizar ni «me gusta» rápidos.

## 2. Decidido con la usuaria

- **Quién ve a quién:**
  - solo miembros con perfil **aprobado** y cuenta **activa**;
  - solo personas del **sexo opuesto**, de **todas las ciudades**;
  - nadie se ve a sí mismo.
- **Antes del interés mutuo:**
  - la **foto principal**;
  - el nombre visible, o el real si la persona eligió mostrarlo;
  - la edad y la ciudad;
  - los datos del perfil (situación familiar, vida, «sobre mí»).
- **Solicitud de presentación** con un mensaje escrito obligatorio.
- **Si la otra persona acepta → interés mutuo:** los dos ven el álbum completo del otro.
- **Número de WhatsApp:**
  - se pide en el perfil y queda **guardado y oculto**;
  - no lo ve nadie, ni siquiera el equipo;
  - se usará en la fase 4, cuando los dos acepten compartirlo.
- **Orden de construcción:** fase 3 «Encontrarse»; fase 4 «Hablar» (chat, compartir contacto, denuncias).

## 3. Decisiones mías (la usuaria las dejó a mi criterio)

- **Lista «Découvrir»:**
  - Por defecto, **todos, los aprobados más recientes primero**. Sin ordenar por popularidad.
  - **Dos filtros opcionales:** edad (de… a…) y ciudad. No más, para que no parezca un catálogo.
  - Se cargan 20 tarjetas cada vez, con un botón «Voir plus».
- **Mensaje de la solicitud:**
  - 20 a 300 caracteres.
  - Se rechazan:
    - teléfonos (6 cifras o más, aunque estén separadas por espacios, puntos o guiones);
    - enlaces (`http`, `www.`, dominios como `.com`/`.ma`);
    - emails (`@`).
  - Así nadie se salta el paso de aceptar.
- **Límites:**
  - **5 solicitudes pendientes** enviadas a la vez, como máximo.
  - Una sola solicitud abierta entre dos personas, en cualquier sentido.
  - Si te la **rechazan**, no puedes volver a escribir a esa persona en **30 días**.
  - Si ella ya te escribió a ti, no puedes enviarle otra: la app te dice que mires tus solicitudes recibidas.
- **Respuestas:**
  - Aceptar o «Non, merci» (rechazo educado: a quien la envió le aparece como «No ha seguido adelante», sin más).
  - Quien la envió puede **retirarla** mientras esté pendiente.
- **Si un perfil deja de estar aprobado o activo:**
  - Por ejemplo, si cambia fotos o el equipo desactiva la cuenta.
  - Desaparece de «Découvrir» y nadie más ve sus fotos hasta que vuelva a estar aprobado.
  - Lo mismo pasa con el álbum de un interés mutuo.
- **WhatsApp:**
  - Formato: `+` opcional y de 8 a 15 cifras; se guarda sin espacios.
  - Va en una tabla aparte, que solo puede leer su dueño. Así no puede salir por error en la ficha que ve el equipo.
- **Menú del miembro (máximo 5 en el móvil):**
  - Accueil, Découvrir, Demandes (con número de recibidas pendientes), Messages («Bientôt»), Mon profil.
  - **Réglages** pasa a un enlace dentro de «Mon profil» y queda en el menú lateral del ordenador.
- **Inicio:** con el perfil aprobado, el botón principal lleva a «Découvrir».

## 4. Pantallas

- **Découvrir (`/app/discover`):**
  - Filtros arriba (edad de/a y ciudad) y cuadrícula de tarjetas (2 columnas en el móvil).
  - Cada tarjeta lleva foto principal protegida, nombre, edad y ciudad.
  - Lista vacía: «Personne ne correspond pour l’instant».
- **Ficha de un miembro (`/app/members/<id>`):**
  - Foto principal, o carrusel del álbum si hay interés mutuo.
  - Nombre, edad y ciudad; «sobre mí»; datos.
  - Abajo, según la relación:
    - «Demander une présentation», que abre una hoja con el mensaje;
    - «Demande envoyée» (con «Retirer»);
    - «Il/Elle vous a écrit → Voir la demande»;
    - «Vous vous intéressez l’un à l’autre» (álbum abierto; el chat llegará en la fase 4);
    - «Pas pour le moment» (rechazado, en espera de 30 días).
- **Demandes (`/app/requests`):**
  - Pestañas «Reçues» y «Envoyées».
  - Cada solicitud muestra la tarjeta de la persona, el mensaje y la fecha.
  - Botones según el caso: Accepter / Non merci, o Retirer.
  - Sección «Intérêt mutuel» con las personas aceptadas.

## 5. Seguridad (en la base de datos)

- **Nadie lee las tablas nuevas directamente:**
  - todo pasa por funciones del servidor que comprueban quién llama;
  - `intros` sin acceso directo;
  - `member_contacts` solo para su dueño.
- **`can_view_photo` amplía quién puede ver una foto:**
  - el dueño y el equipo, como en la fase 2;
  - la **foto principal**, para cualquier miembro aprobado del sexo opuesto si el dueño está aprobado y activo;
  - **cualquier foto** del álbum, si hay interés mutuo aceptado y los dos están aprobados y activos.
- **El equipo** no tiene funciones para leer solicitudes ni mensajes, y tampoco ve el WhatsApp.
- Todas las reglas se prueban con PGlite, igual que en las fases 1 y 2.

## 6. Fuera de esta fase

- Chat, compartir WhatsApp y denuncias (fase 4).
- Estado «Conociendo a alguien», inactivo tras un mes, matrimonios y borrado de datos (fase 5).
- Notificaciones por email (esperan al dominio propio).

## 7. Enfoques

Hay un solo enfoque sensato: seguir con el mismo método de las fases 1 y 2. Son funciones del servidor en Postgres que comprueban permisos, con RLS y pruebas, y páginas de Next.js que las llaman. Se descartan las otras opciones:
- un servicio aparte de búsqueda sería exagerado para cientos de miembros;
- dejar que el navegador lea las tablas directamente obligaría a repetir las reglas de visibilidad en el cliente.
