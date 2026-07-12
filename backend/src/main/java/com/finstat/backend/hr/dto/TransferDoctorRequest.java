package com.finstat.backend.hr.dto;

import java.util.UUID;

/** Переведення лікаря у відділення departmentId, починаючи з місяця fromMonth ("YYYY-MM"). */
public record TransferDoctorRequest(UUID departmentId, String fromMonth) {}
