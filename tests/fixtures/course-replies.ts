/** Invented courses, in the shape Degree Works answers when a student clicks a course. */

/** `( A 101 / O B 102 ) / A @GER200 / A C 103~` reads as rows. `~` allows the same term. */
function toRows(rule: string): object[] {
  if (!rule) return [];
  return rule.split(' / ').map((part) => {
    const [, connector = '', open = '', test, subject = '', number = '', sameTerm = '', close = ''] =
      /^(?:([AO]) )?(\(* ?)(?:@(\w+)|([A-Z]\w*) (\w+)(~?))( ?\)*)$/.exec(part) ?? [];
    return {
      tescCode: test ?? '',
      testScore: '',
      subjectCodePrerequisite: subject,
      courseNumberPrerequisite: number,
      levelCode: 'U',
      minimumGrade: 'D',
      concurrencyIndicator: sameTerm ? 'Y' : '',
      connector,
      leftParenthesis: open.trim(),
      rightParenthesis: close.trim(),
    };
  });
}

export function courseReply(code: string, title: string, credits: string, rule = '', high = '') {
  const [subjectCode, courseNumber] = code.split(' ');
  return {
    courseInformation: {
      courses: [
        {
          subjectCode,
          courseNumber,
          title,
          repeatLimit: '3',
          creditHourLow: credits,
          creditHourHigh: high,
          creditHourIndicator: high ? 'TO' : '',
          descriptionAdditional: [`Prerequisites: see your adviser. ${title}.`],
          attributes: [{ code: 'F2F', description: 'Face-To-Face' }],
          prerequisites: toRows(rule),
          sections: [],
        },
      ],
      mappings: [],
      lastWithoutAComma: {},
    },
  };
}

export const NO_COURSE = {
  courseInformation: { courses: [], error: 'Not found', mappings: [], lastWithoutAComma: {} },
};

/** Replies for the courses still needed in `requirement-table.html`. */
export const REPLIES: Record<string, object> = {
  'MAPS 310': courseReply('MAPS 310', 'Coastal Mapping I', '4', '( MAPS 201 / O GEOG 201 ) / A MAPS 220'),
  'MAPS 220': courseReply('MAPS 220', 'Map Design Studio', '1', 'MAPS 120 / O MAPS 121'),
  'MAPS 330': courseReply('MAPS 330', 'Spatial Statistics', '3', 'STAT 230~ / A @GER200'),
  'STAT 230': NO_COURSE,
};
