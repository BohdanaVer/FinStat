package com.finstat.backend.hr.dto;

import java.util.UUID;

/** Створення лікаря одразу з призначенням у відділення з місяця fromMonth ("YYYY-MM"). */
public record CreateDoctorRequest(String fullName, String notes, UUID departmentId, String fromMonth) {}
