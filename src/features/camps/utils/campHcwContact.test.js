import { describe, expect, it } from 'vitest';
import {
  buildHcwAssignCascade,
  contactToHcwFields,
  listServiceProviderEmployees,
  professionsMatch,
} from './campHcwContact.js';

const contacts = [
  {
    _id: '1',
    contactCategory: 'Healthcare Worker',
    resourceType: 'Freelancer',
    profession: 'Technician',
    state: 'Delhi',
    city: 'New Delhi',
    name: 'Ravi Kumar',
  },
  {
    _id: '2',
    contactCategory: 'Healthcare Worker',
    resourceType: 'Freelancer',
    profession: 'Technician',
    state: 'Maharashtra',
    city: 'Mumbai',
    name: 'Asha Patel',
  },
  {
    _id: '3',
    contactCategory: 'Healthcare Worker',
    resourceType: 'Employee',
    profession: 'Phlebotomist',
    state: 'Delhi',
    city: 'New Delhi',
    name: 'Neha Singh',
  },
];

describe('buildHcwAssignCascade', () => {
  it('filters by resource type, profession, state, and city', () => {
    const cascade = buildHcwAssignCascade(contacts, {
      resourceType: 'Freelancer',
      profession: 'Technician',
      state: 'Delhi',
      city: 'New Delhi',
    });

    expect(cascade.states).toEqual(['Delhi', 'Maharashtra']);
    expect(cascade.cities).toEqual(['New Delhi']);
    expect(cascade.people.map((person) => person.name)).toEqual(['Ravi Kumar']);
  });

  it('lists cities for the selected state only', () => {
    const cascade = buildHcwAssignCascade(contacts, {
      resourceType: 'Freelancer',
      profession: 'Technician',
      state: 'Maharashtra',
    });

    expect(cascade.cities).toEqual(['Mumbai']);
    expect(cascade.people.map((person) => person.name)).toEqual(['Asha Patel']);
  });

  it('matches profession case-insensitively', () => {
    const cascade = buildHcwAssignCascade(contacts, {
      resourceType: 'Freelancer',
      profession: 'technician',
      state: 'Delhi',
    });

    expect(cascade.people.map((person) => person.name)).toEqual(['Ravi Kumar']);
  });

  it('lists directory professions and people for resource type when profession is empty', () => {
    const cascade = buildHcwAssignCascade(contacts, {
      resourceType: 'Freelancer',
      profession: '',
    });

    expect(cascade.professions).toEqual(['Technician']);
    expect(cascade.states).toEqual(['Delhi', 'Maharashtra']);
    expect(cascade.people.map((person) => person.name)).toEqual(['Asha Patel', 'Ravi Kumar']);
  });

  it('lists employees under service providers, not the agency itself', () => {
    const withProvider = [
      ...contacts,
      {
        _id: 'sp1',
        contactCategory: 'Healthcare Worker',
        resourceType: 'Service Provider',
        name: 'Acme Diagnostics',
        state: 'Delhi',
        city: 'New Delhi',
        contact: '9999999999',
        providerEmployees: [
          {
            id: 'e1',
            name: 'Karan Mehta',
            mobile: '9888777666',
            profession: 'Technician',
          },
        ],
      },
      {
        _id: '6',
        contactCategory: 'Healthcare Worker',
        resourceType: 'Full-Time',
        profession: 'Phlebotomist',
        state: 'Delhi',
        city: 'New Delhi',
        name: 'Linked Employee',
        contact: '9777666555',
        serviceProviderContactId: 'sp1',
      },
    ];

    const cascade = buildHcwAssignCascade(withProvider, {
      resourceType: 'Service Provider',
      professions: ['Technician', 'Phlebotomist'],
      state: 'Delhi',
    });

    expect(cascade.people.map((person) => person.name).sort()).toEqual([
      'Karan Mehta',
      'Linked Employee',
    ]);
    expect(cascade.people.some((person) => person.name === 'Acme Diagnostics')).toBe(false);
  });

  it('matches Dietician and Dietitian as the same profession', () => {
    const withDietitian = [
      ...contacts,
      {
        _id: '5',
        contactCategory: 'Healthcare Worker',
        resourceType: 'Full-Time',
        profession: 'Dietitian',
        state: 'Delhi',
        city: 'New Delhi',
        name: 'Priya Shah',
      },
    ];

    const cascade = buildHcwAssignCascade(withDietitian, {
      resourceType: 'Full-Time',
      profession: 'Dietician',
    });

    expect(cascade.people.map((person) => person.name)).toEqual(['Priya Shah']);
  });

  it('filters by any of multiple Client Master professions', () => {
    const cascade = buildHcwAssignCascade(contacts, {
      resourceType: '',
      professions: ['Technician', 'Phlebotomist'],
      state: 'Delhi',
    });

    expect(cascade.people.map((person) => person.name).sort()).toEqual(['Neha Singh', 'Ravi Kumar']);
  });

  it('finds a Service Provider employee by their own city, else by the provider\'s', () => {
    const rows = [{
      _id: 'sp-dl', contactCategory: 'Healthcare Worker', resourceType: 'Service Provider', name: 'DL Agency', state: 'Delhi', city: 'New Delhi',
      providerEmployees: [
        { id: 'e1', name: 'Lives In Pune', mobile: '9000000011', profession: 'Technician', city: 'Pune', state: 'Maharashtra' },
        { id: 'e2', name: 'No City Yet', mobile: '9000000012', profession: 'Technician' },
      ],
    }];
    const names = (filters) => buildHcwAssignCascade(rows, { resourceType: 'Service Provider', ...filters }).people.map((p) => p.name);
    expect(names({ state: 'Maharashtra', city: 'Pune' })).toEqual(['Lives In Pune']);
    expect(names({ state: 'Delhi' })).toEqual(['No City Yet']);
    expect(names({})).toHaveLength(2);
  });

  it('lists Service Provider employees nationwide when state is empty', () => {
    const rows = [
      {
        _id: 'sp-mh',
        contactCategory: 'Healthcare Worker',
        resourceType: 'Service Provider',
        name: 'MH Agency',
        state: 'Maharashtra',
        city: 'Pune',
        providerEmployees: [
          { id: 'e1', name: 'Pune Staff', mobile: '9000000011', profession: 'Technician' },
        ],
      },
      {
        _id: 'sp-dl',
        contactCategory: 'Healthcare Worker',
        resourceType: 'Service Provider',
        name: 'DL Agency',
        state: 'Delhi',
        city: 'New Delhi',
        providerEmployees: [
          { id: 'e2', name: 'Delhi Staff', mobile: '9000000012', profession: 'Technician' },
        ],
      },
    ];

    const nationwide = buildHcwAssignCascade(rows, {
      resourceType: 'Service Provider',
      professions: ['Technician'],
      state: '',
    });
    expect(nationwide.people.map((p) => p.name).sort()).toEqual(['Delhi Staff', 'Pune Staff']);

    const campStateMismatch = buildHcwAssignCascade(rows, {
      resourceType: 'Service Provider',
      professions: ['Technician'],
      state: 'Karnataka',
    });
    expect(campStateMismatch.people).toEqual([]);
    expect(campStateMismatch.filterGap).toBe('state');
    expect(campStateMismatch.assignable.length).toBe(2);
  });

  it('includes Service Provider employees with blank or Other profession', () => {
    const withBlank = [
      {
        _id: 'sp1',
        contactCategory: 'Healthcare Worker',
        resourceType: 'Service Provider',
        name: 'Acme Diagnostics',
        state: 'Delhi',
        city: 'New Delhi',
        providerEmployees: [
          { id: 'e1', name: 'Blank Role', mobile: '9000000001', profession: '' },
          { id: 'e2', name: 'Other Role', mobile: '9000000002', profession: 'Other' },
          { id: 'e3', name: 'Nurse Role', mobile: '9000000003', profession: 'Nurse' },
        ],
      },
    ];

    const cascade = buildHcwAssignCascade(withBlank, {
      resourceType: 'Service Provider',
      professions: ['Technician', 'Phlebotomist'],
    });

    expect(cascade.people.map((person) => person.name).sort()).toEqual([
      'Blank Role',
      'Other Role',
    ]);
    expect(cascade.filterGap).toBeNull();
  });

  it('soft-matches Lab Technician to Technician', () => {
    expect(professionsMatch('Lab Technician', 'Technician')).toBe(true);

    const withAlias = [
      ...contacts,
      {
        _id: '7',
        contactCategory: 'Healthcare Worker',
        resourceType: 'Full-Time',
        profession: 'Lab Technician',
        state: 'Delhi',
        city: 'New Delhi',
        name: 'Alias Tech',
      },
    ];

    const cascade = buildHcwAssignCascade(withAlias, {
      resourceType: 'Full-Time',
      professions: ['Technician'],
    });

    expect(cascade.people.map((person) => person.name)).toEqual(['Alias Tech']);
  });

  it('reports state filterGap when profession matches but state does not', () => {
    const cascade = buildHcwAssignCascade(contacts, {
      resourceType: 'Freelancer',
      professions: ['Technician'],
      state: 'Karnataka',
    });

    expect(cascade.people).toEqual([]);
    expect(cascade.filterGap).toBe('state');
  });

  it('fills hcwCategory from Client Master when contact profession is blank', () => {
    const fields = contactToHcwFields(
      { _id: 'x', name: 'Blank', contact: '91', profession: '' },
      { fallbackProfessions: ['Phlebotomist', 'Technician'] },
    );
    expect(fields.hcwCategory).toBe('Phlebotomist');
  });

  it('lists each Service Provider employee with their own campAmount', () => {
    const rows = [
      {
        _id: 'sp1',
        contactCategory: 'Healthcare Worker',
        resourceType: 'Service Provider',
        name: 'Acme Diagnostics',
        state: 'Delhi',
        city: 'New Delhi',
        campAmount: 9999,
        providerEmployees: [
          { id: 'e1', name: 'Karan Mehta', mobile: '9888777666', profession: 'Technician', campAmount: 1500 },
          { id: 'e2', name: 'Neha Rao', mobile: '9888777667', profession: 'Technician', campAmount: 2100 },
        ],
      },
    ];
    const people = listServiceProviderEmployees(rows);
    expect(people.find((p) => p.name === 'Karan Mehta')?.campAmount).toBe(1500);
    expect(people.find((p) => p.name === 'Neha Rao')?.campAmount).toBe(2100);
  });

  it('does not seed campAmount on assignment — only Executed camps auto-pick payout', () => {
    const fields = contactToHcwFields({
      _id: 'hcw-1',
      name: 'Ravi',
      contact: '9111000001',
      profession: 'Nurse',
      campAmount: 2500,
    });
    expect(fields.campAmount).toBeUndefined();
    expect(fields.totalPayout).toBeUndefined();
    expect(fields.hcwContactId).toBe('hcw-1');
  });
});
