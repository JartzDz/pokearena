FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /service-go .

FROM alpine:3.20
RUN adduser -D app && mkdir -p /logs && chown app /logs
USER app
COPY --from=build /service-go /service-go
COPY catalog/LICENSE-PokeAPI.txt /usr/share/licenses/pokearena/LICENSE-PokeAPI.txt
EXPOSE 8080
ENTRYPOINT ["/service-go"]

