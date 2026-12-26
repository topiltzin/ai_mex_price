import { getSecret } from 'astro:env/server';

/** Quién responde por los datos personales. La ley pide publicar su identidad y domicilio. */
export function responsable() {
  const [nombre, correo, domicilio] = ['RESPONSABLE_NOMBRE', 'RESPONSABLE_CORREO', 'RESPONSABLE_DOMICILIO'].map((k) => getSecret(k)?.trim());
  return nombre && correo && domicilio ? { nombre, correo, domicilio } : null;
}

/** En internet no se reciben altas hasta que el aviso de privacidad esté completo. */
export const altaAbierta = () => !process.env.VERCEL || responsable() !== null;
