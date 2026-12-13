// Crea un verificador o restablece su contraseña y su 2FA.
// Uso: node scripts/crear-admin.mjs correo@dominio.com   (pide la contraseña)
import { createInterface } from 'node:readline/promises'
import bcrypt from 'bcryptjs'
import pg from 'pg'

const email = process.argv[2]?.trim().toLowerCase()
if (!email?.includes('@') || !process.env.DATABASE_URL) {
  console.error('Uso: DATABASE_URL=... node scripts/crear-admin.mjs correo@dominio.com')
  process.exit(1)
}

let password = process.env.ADMIN_PASSWORD
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  password = await rl.question('Contraseña (mín. 12 caracteres, se verá al escribir): ')
  rl.close()
}
if (password.length < 12 || Buffer.byteLength(password) > 72) {
  console.error('La contraseña debe tener entre 12 y 72 caracteres.')
  process.exit(1)
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
await db.query(
  `INSERT INTO public.admins (email, password_hash) VALUES ($1, $2)
   ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash,
     totp_secret = NULL, totp_activado = false, totp_ultimo_paso = NULL`,
  [email, await bcrypt.hash(password, 12)]
)
await db.end()
console.log(`Listo: ${email}. Entra en /admin/login y configura el 2FA.`)
