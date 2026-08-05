package com.finstat.backend.import_excel.dto;

import java.util.UUID;

/** Додати нового лікаря під час мапінгу: ПІБ + відділення. */
public record CreateMappedDoctorRequest(String fullName, UUID departmentId) {}
