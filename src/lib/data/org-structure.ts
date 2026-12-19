export interface DesignationGroup {
  label: string;
  options: readonly string[];
}

export const DESIGNATION_GROUPS: readonly DesignationGroup[] = [
  {
    label: 'Leadership',
    options: [
      'CEO',
      'Co-Founder',
      'Managing Director',
      'Director',
      'Operations Head',
      'Project Manager',
    ],
  },
  {
    label: 'Development',
    options: [
      'Software Developer',
      'Web Developer',
      'Frontend Developer',
      'Backend Developer',
      'Full-Stack Developer',
      'UI/UX Designer',
      'QA Engineer',
      'Software Tester',
      'DevOps Engineer',
      'AI Engineer',
    ],
  },
  {
    label: 'Creative',
    options: [
      'Graphic Designer',
      'Video Editor',
      'Videographer',
      'Photographer',
      'Motion Graphics Designer',
      'Content Creator',
      'Creative Director',
    ],
  },
  {
    label: 'Marketing',
    options: [
      'Digital Marketing Manager',
      'Social Media Manager',
      'Performance Marketing Executive',
      'SEO Specialist',
      'Business Development Executive',
      'Client Relationship Manager',
    ],
  },
  {
    label: 'Administration',
    options: [
      'HR Executive',
      'Finance Executive',
      'Administrative Executive',
    ],
  },
] as const;

export const ALL_STANDARD_DESIGNATIONS: readonly string[] = DESIGNATION_GROUPS.flatMap(
  (g) => g.options
);

export const AGENCY_DEPARTMENTS: readonly string[] = [
  'Executive',
  'Development',
  'Design',
  'Creative & Media',
  'Marketing',
  'Operations',
  'Finance',
  'Human Resources',
] as const;

export const AGENCY_EMPLOYMENT_TYPES = [
  'Full-Time',
  'Part-Time',
  'Internship',
  'Contract',
  'Temporary',
] as const;
