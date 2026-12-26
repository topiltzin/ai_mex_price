// Crea .env con una clave de revisión la primera vez que se usa el proyecto en una computadora.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

if (!existsSync('.env')) writeFileSync('.env', `ADMIN_PASSWORD=${randomBytes(12).toString('hex')}\n`);
const clave = readFileSync('.env', 'utf8').match(/^ADMIN_PASSWORD=(.*)$/m)?.[1];
console.log(`\n  Alta:     http://localhost:4321/alta/\n  Revisión: http://localhost:4321/admin/\n  Usuario:  admin\n  Clave:    ${clave ?? '(falta ADMIN_PASSWORD en .env)'}\n`);
