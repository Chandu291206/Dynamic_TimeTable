require('dotenv').config();
const prisma = require('../src/config/database');
const { extractElectiveTag } = require('../src/services/timetable.service');

const APPLY = process.argv.includes('--apply');

function normalizeText(str) {
  return String(str || '').trim().toUpperCase();
}

function findMatchingCourse(slot, courses) {
  const code = normalizeText(slot.subject?.code);
  const name = normalizeText(slot.subject?.name);
  const slotTag = extractElectiveTag(code) || extractElectiveTag(name);

  if (!code && !name && !slotTag) return null;

  for (const c of courses) {
    const sf = normalizeText(c.shortform);
    const cname = normalizeText(c.course_name);
    const ccode = normalizeText(c.course_code);
    const ctag = extractElectiveTag(c.shortform) || extractElectiveTag(c.course_name) || extractElectiveTag(c.course_code);

    if (
      (code && (code === sf || code === cname || code === ccode)) ||
      (name && (name === sf || name === cname || name === ccode)) ||
      (slotTag && ctag && (slotTag === ctag || slotTag === ctag.split('-')[0] || ctag === slotTag.split('-')[0]))
    ) {
      return c;
    }
  }
  return null;
}

function extractFacultyRef(course) {
  if (!course || !course.faculty) return null;
  if (typeof course.faculty === 'string') {
    const name = course.faculty.trim();
    return name ? { name, staffId: course.staff_id || null } : null;
  }
  if (Array.isArray(course.faculty) && course.faculty[0]) {
    const f = course.faculty[0];
    return {
      name: (f.name || '').trim() || null,
      staffId: (f.staff_id || f.staffId || '').trim() || null,
    };
  }
  return null;
}

async function main() {
  const [classes, allFaculty] = await Promise.all([
    prisma.classRoom.findMany({
      include: {
        slots: {
          include: { subject: true, faculty: true },
        },
      },
      orderBy: [{ year: 'asc' }, { branch: 'asc' }, { section: 'asc' }],
    }),
    prisma.faculty.findMany(),
  ]);

  const facByStaffId = new Map();
  const facByName = new Map();
  for (const f of allFaculty) {
    if (f.staffId) facByStaffId.set(f.staffId.trim().toUpperCase(), f);
    if (f.name) facByName.set(f.name.trim().toLowerCase(), f);
  }

  let inspected = 0;
  let updated = 0;
  let unmatched = 0;

  for (const cls of classes) {
    const courses = cls.metadata?.courses || [];
    const label = `Y${cls.year}-${cls.branch}-${cls.section}`;

    for (const slot of cls.slots) {
      const code = normalizeText(slot.subject?.code);
      const name = normalizeText(slot.subject?.name);
      const tag = extractElectiveTag(code) || extractElectiveTag(name);

      // Focus on OE / PE slots or any slot missing faculty
      const isOePe = Boolean(tag) || /\b(OE|PE)\b/i.test(code) || /\b(OE|PE)\b/i.test(name);
      if (!isOePe) continue;

      inspected += 1;
      const matchedCourse = findMatchingCourse(slot, courses);
      const facRef = extractFacultyRef(matchedCourse);

      let matchedFaculty = null;
      if (facRef?.staffId) {
        matchedFaculty = facByStaffId.get(facRef.staffId.toUpperCase()) || null;
      }
      if (!matchedFaculty && facRef?.name) {
        matchedFaculty = facByName.get(facRef.name.toLowerCase()) || null;
      }

      if (matchedFaculty && slot.facultyId !== matchedFaculty.id) {
        console.log(
          `[MATCH] ${label} | Day ${slot.day} ${slot.startTime}-${slot.endTime} | Subj: ${slot.subject?.code} (${slot.subject?.name}) -> Faculty: ${matchedFaculty.name} (${matchedFaculty.staffId}, id=${matchedFaculty.id})`
        );
        if (APPLY) {
          await prisma.timetableSlot.update({
            where: { id: slot.id },
            data: { facultyId: matchedFaculty.id },
          });
        }
        updated += 1;
      } else if (matchedFaculty && slot.facultyId === matchedFaculty.id) {
        // Already mapped
      } else {
        unmatched += 1;
        console.log(
          `[UNMATCHED] ${label} | Day ${slot.day} ${slot.startTime}-${slot.endTime} | Subj: ${slot.subject?.code} | Course: ${matchedCourse?.course_name || 'none'} | FacRef: ${JSON.stringify(facRef)} | CurrentFac: ${slot.faculty?.name || 'null'}`
        );
      }
    }
  }

  console.log(`\nSummary (${APPLY ? 'APPLIED' : 'DRY RUN'}): inspected=${inspected}, mapped=${updated}, unmatched=${unmatched}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
