/** Первый администратор: npm run user:create-admin -w server -- <логин> <пароль> */
import bcrypt from 'bcryptjs';
import { createAppRepo } from '../repo';

const [login = 'admin', password] = process.argv.slice(2);
if (!password || password.length < 8) {
  console.error('Укажите пароль не короче 8 символов: npm run user:create-admin -w server -- admin <пароль>');
  process.exit(1);
}
const repo = createAppRepo();
if (await repo.getUserByLogin(login)) {
  console.error(`Пользователь ${login} уже существует`);
  process.exit(1);
}
await repo.createUser({
  login, fullName: 'Администратор', role: 'Администратор', species: null, brigade: null,
  subsystems: ['arm', 'sel', 'breed', 'admin'], blocked: false, passwordHash: await bcrypt.hash(password, 10),
});
console.log(`Администратор ${login} создан (${repo.kind})`);
process.exit(0);
