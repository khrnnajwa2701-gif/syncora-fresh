import { PrismaPg } from '@prisma/adapter-pg';
import generatedPrisma from '../../generated/prisma/index.js';
import { settings } from './settings.js';

const { PrismaClient } = generatedPrisma;
const adapter = new PrismaPg({ connectionString: settings.databaseUrl });

export const prisma = new PrismaClient({ adapter });
