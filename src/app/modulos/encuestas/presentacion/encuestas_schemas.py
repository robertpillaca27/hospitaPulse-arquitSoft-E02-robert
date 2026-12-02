"""Public request and response schemas for the survey API."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, StrictStr


class PreguntaResponse(BaseModel):
    """Question fields required by the anonymous survey form."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    orden: int
    dimension: str
    texto: str
    invertida: bool = False
    grupo: Literal["bienestar", "equipo"] = "bienestar"


class EncuestaResponse(BaseModel):
    """Public survey metadata and Likert questions."""

    id: str
    anio: int
    mes: int
    titulo: str
    descripcion: str
    estado: str
    preguntas: list[PreguntaResponse]
    tipo: Literal["bienestar", "equipo"] = "bienestar"
    disponible: bool = True


class ConfiguracionEncuestasRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    modo: Literal["automatico", "manual"]
    formato_clima: Literal["independiente", "integrada"] | None = None


class PreguntaManualRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    dimension: Literal["bienestar", "apoyo", "comunicación", "reconocimiento", "carga laboral"]
    texto: str = Field(min_length=1, max_length=300)
    invertida: bool = False
    grupo: Literal["bienestar", "equipo"] = "bienestar"


class CrearEncuestaRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    anio: int = Field(ge=2000, le=2100)
    mes: int = Field(ge=1, le=12)
    titulo: str = Field(min_length=1, max_length=160)
    descripcion: str = Field(min_length=1, max_length=500)
    preguntas: list[PreguntaManualRequest] = Field(min_length=1, max_length=30)
    tipo: Literal["bienestar", "equipo"] = "bienestar"


class RespuestaItemRequest(BaseModel):
    """A single strict 1-5 Likert answer."""

    model_config = ConfigDict(extra="forbid")

    pregunta_id: StrictStr = Field(min_length=1)
    valor: StrictInt = Field(ge=1, le=5)


class RegistrarRespuestasRequest(BaseModel):
    """Complete anonymous answer submission."""

    model_config = ConfigDict(extra="forbid")

    respuestas: list[RespuestaItemRequest] = Field(min_length=1)


class RegistrarRespuestasResponse(BaseModel):
    """Identity-free acknowledgment returned after submission."""

    status: str
    mensaje: str
    anonima: bool


class IndicadorDimensionResponse(BaseModel):
    """Average for one dimension after the privacy threshold is met."""

    dimension: str
    promedio: float


class IndicadoresResponse(BaseModel):
    """Privacy-safe aggregate results for a requested survey month."""

    anio: int
    mes: int
    enmascarado: bool
    total_respuestas: int | None
    promedio_general: float | None
    dimensiones: list[IndicadorDimensionResponse]
