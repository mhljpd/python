import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'
import './migrate.js'
import * as store from '../repos/store.js'

async function seed() {
  if (store.countUsers() === 0) {
    const adminId = nanoid()
    store.createUser({
      id: adminId,
      username: 'admin',
      passwordHash: await bcrypt.hash('Admin123!', 10),
      displayName: '系统管理员',
      role: 'admin',
      classes: [],
    })

    const teacherId = nanoid()
    store.createUser({
      id: teacherId,
      username: 'teacher1',
      passwordHash: await bcrypt.hash('Teach123!', 10),
      displayName: '张老师',
      role: 'homeroom',
      classes: [],
    })
    console.log('Seeded users: admin / Admin123! , teacher1 / Teach123! (班主任)')
  } else {
    console.log('Users already exist, skip user seed')
  }
}

seed().catch((e) => {
  console.error(e)
  process.exit(1)
})
