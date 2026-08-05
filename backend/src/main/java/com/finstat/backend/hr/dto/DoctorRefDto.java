package com.finstat.backend.hr.dto;

import java.util.UUID;

/** Легке посилання на лікаря (id + ПІБ) для мапінгу та відображення в інших модулях. */
public record DoctorRefDto(UUID id, String fullName) {}
