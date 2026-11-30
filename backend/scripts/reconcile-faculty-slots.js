require('dotenv').config();
const prisma = require('../src/config/database');
const { reconcileSlotsForFaculty } = require('../src/services/faculty-reconcile.service');

const APPLY = process.argv.includes('--apply');

async function main() {
  const result = await reconcileSlotsForFaculty(null, { dryRun: !APPLY });
  for (const u of result.updates) {
    console.log(`[${APPLY ? 'UPDATED' : 'MATCH'}] ${u.classLabel} | Day ${u.day} ${u.startTime} | ${u.subject} -> facultyId=${u.facultyId}${u.batchBFacultyId ? `, batchBFacultyId=${u.batchBFacultyId}` : ''}`);
  }
  console.log(`\nSummary (${APPLY ? 'APPLIED' : 'DRY RUN'}): inspectedSlots=${result.inspectedSlots}, updatedSlots=${result.updatedSlots}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
