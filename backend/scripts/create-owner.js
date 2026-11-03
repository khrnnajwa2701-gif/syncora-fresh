import readline from 'node:readline';
import { prisma } from '../src/config/database.js';
import { hashPassword } from '../src/utils/password.js';
import { registerSchema } from '../src/validators/auth.validator.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let muted = false;
const writeOriginal = rl._writeToOutput.bind(rl);
rl._writeToOutput = (text) => {
  if (!muted) writeOriginal(text);
};

const ask = (question) => new Promise((resolve) => rl.question(question, resolve));

function askHidden(question) {
  process.stdout.write(question);
  muted = true;
  return new Promise((resolve) => {
    rl.question('', (answer) => {
      muted = false;
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

try {
  const database = new URL(process.env.DATABASE_URL).pathname;
  console.log(`Database tujuan: ${database}`);

  const role = await prisma.role.findUniqueOrThrow({
    where: { name: 'OWNER' },
    include: { _count: { select: { users: true } } },
  });
  if (role._count.users > 0) {
    throw new Error('Akun OWNER sudah ada. Skrip dihentikan.');
  }

  const username = await ask('Username OWNER: ');
  const email = await ask('Email OWNER: ');
  const password = await askHidden('Password (minimal 12 karakter, tidak terlihat saat diketik): ');
  const confirmation = await askHidden('Ulangi password: ');

  if (password !== confirmation) throw new Error('Password tidak sama.');
  if (password.length < 12) throw new Error('Password OWNER minimal 12 karakter.');

  const input = registerSchema.parse({ username, email, password });
  const user = await prisma.user.create({
    data: {
      username: input.username,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      roleId: role.id,
    },
  });

  console.log(`Akun OWNER dibuat: ${user.username}`);
} catch (error) {
  console.error(error.issues ? error.issues.map((issue) => issue.message).join('\n') : error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await prisma.$disconnect();
}
