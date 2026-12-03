export interface Student {
  id: string;
  user_id: string;
  roll_number: string;
  department_id: string;
  course_id: string;
  current_semester: number;
  admission_date: string;
  date_of_birth?: string;
  address?: string;
  guardian_name?: string;
  guardian_phone?: string;
  user?: import('./user').User;
}
